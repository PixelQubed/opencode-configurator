import { lstat, realpath } from "node:fs/promises"
import { homedir } from "node:os"
import { isAbsolute, join, relative, resolve } from "node:path"
import type { Plugin } from "@opencode/plugin/tui"
import { parseTree, type Node } from "jsonc-parser"
import { titleCase } from "../core/descriptions"
import { atomicWrite, ConcurrentEditError, readState, serialise, type FileState } from "../main/files"
import { applyChanges, parseJsonc, type Change } from "../shared/core/jsonc-edit"
import { validate, type Json, type JsonObject, type JsonSchema } from "../shared/core/options"
import type { Field, Section, SettingsPage, Value } from "./settings"

const PAGE = "opencode"
const CLI_SCHEMA = "https://opencode.ai/v2/cli.json"
const MAX_CONFIG_BYTES = 512 * 1024
const VERIFIED_CLIENTS = new Set(["2.4.5", "2.5.1"])

interface Setting {
  readonly id: string
  readonly title: string
  readonly help: string
  readonly kind: "boolean" | "choice" | "text"
  readonly schema: JsonSchema
  readonly default: Value
  readonly options?: Field["options"]
}

const toggle = (id: string, title: string, help: string, value: boolean): Setting =>
  ({ id, title, help, kind: "boolean", schema: { type: "boolean" }, default: value })

const choice = (id: string, title: string, help: string, value: string, options: Readonly<Record<string, string>>): Setting =>
  ({ id, title, help, kind: "choice", schema: { type: "string", enum: Object.keys(options) }, default: value,
    options: Object.entries(options).map(([value, label]) => ({ value, label })) })

// The intersection of the 2.4.5 and 2.5.1 TUI schemas. The defaults follow the host consumers.
// https://github.com/anomalyco/opencode/blob/v2.4.5/packages/tui/src/config/index.tsx
// https://github.com/anomalyco/opencode/blob/v2.5.1/packages/tui/src/config/index.tsx
const groups: readonly { id: string; title: string; settings: readonly Setting[] }[] = [
  { id: "appearance", title: "Appearance", settings: [
    { id: "theme.name", title: "Theme", help: "Selects a built-in or installed terminal theme.", kind: "text",
      schema: { type: "string", minLength: 1, maxLength: 96, pattern: String.raw`^[\p{L}\p{N}][\p{L}\p{N} ._-]*$` }, default: "opencode" },
    choice("theme.mode", "Theme Mode", "Follows the terminal appearance or selects light or dark colours.", "system", { system: "System", light: "Light", dark: "Dark" }),
    toggle("animations", "Interface Animations", "Enables motion effects in the terminal interface.", true),
    choice("cursor.style", "Cursor Shape", "Uses a custom cursor shape in input fields or keeps the terminal shape.", "block", { block: "Block", underline: "Underline", line: "Line", default: "Terminal Default" }),
    toggle("cursor.blinking", "Cursor Blink", "Blinks the input cursor when a custom cursor shape is selected.", true),
  ] },
  { id: "input", title: "Input", settings: [
    toggle("mouse", "Mouse Capture", "Allows OpenCode to handle terminal mouse input.", true),
    toggle("prompt.hints", "Prompt Shortcut Hints", "Shows agent and command palette shortcuts below the prompt.", true),
    choice("prompt.paste", "Paste Display", "Collapses large pastes to a placeholder or displays the full text.", "compact", { compact: "Compact", full: "Full" }),
  ] },
  { id: "session", title: "Session", settings: [
    choice("session.sidebar", "Sidebar", "Shows the session sidebar automatically when the window has room.", "auto", { auto: "Automatic", hide: "Hidden" }),
    toggle("session.scrollbar", "Transcript Scrollbar", "Shows a scrollbar alongside the conversation.", false),
    choice("session.submit_scroll", "Scroll After Sending", "Jumps to the latest message or keeps the current scroll position after sending.", "bottom", { bottom: "Jump to Latest", keep: "Keep Position" }),
  ] },
  { id: "tabs", title: "Session Tabs", settings: [
    choice("tabs.mode", "Tabs", "Shows or hides session tabs according to the terminal environment or your explicit choice.", "auto", { auto: "Automatic", on: "Always Show", off: "Hide" }),
    choice("tabs.scope", "Tab Scope", "Keeps open tabs per launch directory or shares one set across directories.", "cwd", { cwd: "Per Directory", global: "Global" }),
    choice("tabs.layout", "Tab Layout", "Places session tabs across the screen or in a vertical strip.", "horizontal", { horizontal: "Horizontal", vertical: "Vertical" }),
  ] },
]

type Target = { readonly directory: string; readonly dev: number; readonly ino: number }
type Snapshot = { readonly target: Target; readonly state: FileState; readonly value: JsonObject }
type Undo = { readonly before: Snapshot; readonly after: Snapshot }
type View = { readonly snapshot?: Snapshot; readonly undo?: Undo; readonly status: string }

interface LocalClient {
  readonly version: string
  readonly env: NodeJS.ProcessEnv
  readonly home?: string
  readonly themeMode: () => "dark" | "light"
}

class CliSettingsError extends Error {}

function configDirectory(env: NodeJS.ProcessEnv, home = homedir()): string {
  const root = env.OPENCODE_CONFIG_DIR ?? (env.XDG_CONFIG_HOME || home)
  // The host uses filesystem paths from its own process environment. Reject a relative or UNC root instead of
  // guessing which profile it names, especially when the active project belongs to an attached service.
  if (!isAbsolute(root) || /^[\\/]{2}/.test(root) || root.split(/[\\/]/).includes("..")) {
    throw new CliSettingsError("The terminal configuration directory must be an absolute local path. Check the launch environment.")
  }
  return resolve(env.OPENCODE_CONFIG_DIR ?? join(root, env.XDG_CONFIG_HOME ? "opencode" : ".config/opencode"))
}

const missing = (error: unknown): boolean => (error as NodeJS.ErrnoException).code === "ENOENT"

async function checkedTarget(directory: string): Promise<Target> {
  const info = await lstat(directory)
  const canonical = await realpath(directory)
  if (info.isSymbolicLink() || relative(directory, canonical) !== "") {
    throw new CliSettingsError("The local configuration directory resolves through a link. Use the actual terminal profile directory.")
  }
  if (!info.isDirectory()) throw new CliSettingsError("The local configuration path must be a directory.")
  return { directory: canonical, dev: info.dev, ino: info.ino }
}

async function inspectedFile(path: string) {
  const info = await lstat(path).catch((error) => {
    if (missing(error)) return undefined
    throw error
  })
  if (info && (!info.isFile() || info.isSymbolicLink() || info.nlink !== 1)) {
    throw new CliSettingsError("Local cli.json must be a regular file with no links.")
  }
  if (info && info.size > MAX_CONFIG_BYTES) throw new CliSettingsError("Local cli.json is too large to edit here.")
  return info
}

function parseConfig(text: string): JsonObject {
  // The editor and host must agree on which occurrence to change. Stop before parsing to ordinary objects if
  // structural keys could affect the prototype of the JSONC parser's result.
  const tree = parseTree(text, [], { allowTrailingComma: true })
  const pending: Node[] = tree ? [tree] : []
  while (pending.length) {
    const node = pending.pop()!
    if (node.type === "object") {
      const names = new Set<string>()
      for (const entry of node.children ?? []) {
        const key = entry.children?.[0]?.value as string | undefined
        if (key === undefined) continue
        if (names.has(key) || key === "__proto__" || key === "constructor" || key === "prototype") {
          throw new CliSettingsError("Local CLI settings contain duplicate or unsafe keys. Correct the file before editing here.")
        }
        names.add(key)
      }
    }
    for (const child of node.children ?? []) pending.push(child)
  }
  const parsed = parseJsonc(text)
  if (!parsed.value) throw new CliSettingsError("Local CLI settings must contain one valid JSON object. Correct the file before editing here.")
  return parsed.value
}

async function readSnapshot(directory: string): Promise<Snapshot> {
  const target = await checkedTarget(directory)
  const path = join(target.directory, "cli.json")
  const before = await inspectedFile(path)
  const state = await readState(path)
  const after = await inspectedFile(path)
  if (Boolean(before) !== state.exists || after?.ino !== before?.ino || after?.dev !== before?.dev ||
      after?.mtimeMs !== before?.mtimeMs || after?.size !== before?.size ||
      (after && (state.baseline?.ino !== after.ino || state.baseline.dev !== after.dev))) {
    throw new CliSettingsError("Local cli.json changed while it was being read or could not be read. Refresh and try again.")
  }
  const checked = await checkedTarget(directory)
  if (checked.dev !== target.dev || checked.ino !== target.ino) throw new CliSettingsError("The terminal profile directory changed. Refresh and try again.")
  return { target, state, value: parseConfig(state.text) }
}

function sameSnapshot(a: Snapshot, b: Snapshot): boolean {
  return a.target.directory === b.target.directory && a.target.dev === b.target.dev && a.target.ino === b.target.ino &&
    a.state.hash === b.state.hash && a.state.baseline?.ino === b.state.baseline?.ino &&
    a.state.baseline?.dev === b.state.baseline?.dev && a.state.baseline?.mode === b.state.baseline?.mode
}

function stored(value: JsonObject, path: readonly string[]): { value?: Json; blocked: boolean } {
  if (path.length === 1) return { value: Object.hasOwn(value, path[0]!) ? value[path[0]!] : undefined, blocked: false }
  const [group, key] = path as readonly [string, string]
  if (!Object.hasOwn(value, group)) return { blocked: false }
  const container = value[group]
  if (!container || typeof container !== "object" || Array.isArray(container)) return { blocked: true }
  return { value: Object.hasOwn(container, key) ? (container as JsonObject)[key] : undefined, blocked: false }
}

function validateSetting(setting: Setting, value: Json): string | undefined {
  // The vendored validator expects an object. Use it only on the supported scalar to avoid echoing arbitrary values.
  const issue = validate({ value }, { type: "object", properties: { value: setting.schema } }).issues[0]
  if (!issue) return undefined
  return setting.id === "theme.name" ? "Use a theme name of 1–96 characters, starting with a letter or number. Spaces, dots, hyphens and underscores are allowed." : issue.message
}

const validScalar = (setting: Setting, value: Json | undefined): Value | undefined =>
  (typeof value === "string" || typeof value === "boolean" || typeof value === "number") && !validateSetting(setting, value) ? value : undefined

function display(value: Value): string {
  return typeof value === "boolean" ? (value ? "On" : "Off") : String(value)
}

function localMessage(error: unknown): string {
  return error instanceof CliSettingsError ? error.message : error instanceof ConcurrentEditError
    ? "Local cli.json changed before the write completed. Refresh and review the latest settings."
    : "Could not access local cli.json in the terminal profile. Check the directory and permissions, then refresh."
}

type LocalPage = SettingsPage & { refresh?: () => Promise<void> }

export function localCliPage(client: LocalClient, changed = () => {}): LocalPage {
  const page = (sections: SettingsPage["sections"]): SettingsPage => ({ id: PAGE, title: "OpenCode", sections })
  if (!VERIFIED_CLIENTS.has(client.version)) return page(() => [{ id: "local", title: "Local Terminal Settings", fields: [
    { id: "compatibility", kind: "info", title: "Settings Unavailable", help: "This editor supports the local CLI configuration on OpenCode 2.4.5 and 2.5.1." },
  ] }])

  let state: View = { status: "Reading local cli.json…" }
  const view = () => state
  const setView = (next: View | ((prev: View) => View)) => {
    state = typeof next === "function" ? next(state) : next
    changed()
  }
  const inlineText = client.env.OPENCODE_CLI_CONFIG_CONTENT
  let inline: JsonObject = {}
  let inlineUnknown = false
  if (inlineText) {
    try {
      if (Buffer.byteLength(inlineText) > MAX_CONFIG_BYTES) throw new Error()
      inline = parseConfig(inlineText)
      inlineUnknown = groups.some((group) => group.settings.some((setting) => {
        const candidate = stored(inline, setting.id.split("."))
        return candidate.blocked || (candidate.value !== undefined && validScalar(setting, candidate.value) === undefined)
      }))
    } catch {
      inlineUnknown = true
    }
  }

  const refresh = () => serialise(async () => {
    try {
      const snapshot = await readSnapshot(configDirectory(client.env, client.home))
      const undo = view().undo
      setView({ snapshot, undo: undo && sameSnapshot(undo.after, snapshot) ? undo : undefined,
        status: snapshot.state.exists ? "Local cli.json is ready." : "The first change will create local cli.json." })
    } catch (error) {
      setView({ status: localMessage(error) })
    }
  })
  void refresh()

  function update(expected: Snapshot, changes: readonly Change[], restore?: Undo): Promise<void> {
    return serialise(async () => {
      try {
        if (view().snapshot !== expected) throw new CliSettingsError("The preview is out of date. Open the setting again and review the latest value.")
        const directory = configDirectory(client.env, client.home)
        const current = await readSnapshot(directory)
        if (!sameSnapshot(expected, current)) throw new CliSettingsError("Local cli.json changed since this preview. Refresh and review the latest settings.")
        const edits = changes.filter(({ path, value }) => {
          const field = stored(current.value, path)
          if (field.blocked) throw new CliSettingsError("The containing setting must be an object. Correct local cli.json before editing it here.")
          return field.value !== value
        })
        if (!restore && edits.length === 0) return
        const next = restore ? restore.before.state.text : applyChanges(current.state.text, current.state.exists
          ? edits : [{ path: ["$schema"], value: CLI_SCHEMA }, ...edits])
        if (Buffer.byteLength(next) > MAX_CONFIG_BYTES) throw new CliSettingsError("The edit would make local cli.json too large.")
        const verified = parseConfig(next)
        if (edits.some(({ path, value }) => stored(verified, path).value !== value)) {
          throw new CliSettingsError("The requested settings could not be applied safely.")
        }
        await atomicWrite(current.state, next)
        const snapshot = await readSnapshot(directory)
        if (snapshot.state.text !== next || snapshot.state.bom !== current.state.bom) {
          throw new CliSettingsError("Local cli.json changed after the write. Refresh before making another change.")
        }
        setView({ snapshot, undo: current.state.exists && !restore ? { before: current, after: snapshot } : undefined,
          status: restore ? "Previous local cli.json restored." : "Saved to local cli.json. The terminal reloads valid edits. Reopen the terminal if the change does not appear." })
      } catch (error) {
        const message = localMessage(error)
        setView((value) => ({ ...value, status: message }))
        throw new CliSettingsError(message)
      }
    })
  }

  function settingsField(snapshot: Snapshot, setting: Setting): Field {
    const path = setting.id.split(".")
    const saved = stored(snapshot.value, path)
    const savedValue = validScalar(setting, saved.value)
    const overlay = validScalar(setting, stored(inline, path).value)
    const legacy = setting.id === "tabs.mode" ? stored(snapshot.value, ["tabs", "enabled"]).value : undefined
    const legacyInline = setting.id === "tabs.mode" ? stored(inline, ["tabs", "enabled"]).value : undefined
    const legacyMode = typeof legacy === "boolean" ? (legacy ? "on" : "off") : undefined
    const legacyOverlay = typeof legacyInline === "boolean" ? (legacyInline ? "on" : "off") : undefined
    const inherited = overlay ?? legacyOverlay
    const source = inherited !== undefined ? "Inline override" : savedValue !== undefined ? "Local cli.json" : legacyMode !== undefined ? "Legacy tab setting" : "OpenCode default"
    const effective = inherited ?? savedValue ?? legacyMode ?? setting.default
    const savedLabel = saved.blocked || (saved.value !== undefined && savedValue === undefined) ? "Invalid" : savedValue === undefined ? "Unset" : display(savedValue)
    const effectiveLabel = inlineUnknown || savedLabel === "Invalid" ? "Unavailable" : `${display(effective)} (${source})`
    const help = `${setting.help} Saved ${savedLabel}. Inferred ${effectiveLabel}.${saved.blocked ? " The containing setting must be an object." : ""}${setting.id === "theme.mode" ? ` Active appearance ${titleCase(client.themeMode())}.` : ""}`
    return {
      id: setting.id, title: setting.title, kind: setting.kind, help, value: savedValue, default: setting.default, options: setting.options,
      validate: (value) => validateSetting(setting, value),
      set: saved.blocked ? undefined : (value) => {
        const issue = validateSetting(setting, value)
        if (issue) throw new CliSettingsError(issue)
        return update(snapshot, [{ path, value }])
      },
      reset: saved.blocked || saved.value === undefined ? undefined : () => update(snapshot, [{ path, value: undefined }]),
    }
  }

  const settings = page(() => {
    const { snapshot, undo, status } = view()
    const local: Section = { id: "local", title: "Local Terminal Profile",
      description: "Settings apply to this terminal’s local cli.json, including when attached to another server.", fields: [
        { id: "config-status", kind: "info", title: "Configuration Status", help: status },
        ...(inlineText ? [{ id: "inline-override", kind: "info" as const, title: "Inline CLI Configuration",
          help: inlineUnknown ? "The launch override could not be interpreted. Effective values are unavailable." : "Values set by the launch override take precedence over the saved file until the terminal restarts with a different environment." }] : []),
        { id: "refresh", kind: "action", title: "Refresh Local Settings", help: "Reads the current file and discards stale previews.", run: refresh },
        ...(snapshot && undo ? [{ id: "restore", kind: "action" as const, title: "Restore Previous File", confirm: true,
          help: "Restores the file from before the last successful save while it still matches that save.", run: () => update(snapshot, [], undo) }] : []),
      ] }
    if (!snapshot) return [local]
    return [...groups.map((group): Section => {
      const fields = group.settings.map((setting) => settingsField(snapshot, setting))
      const edits = fields.filter((field) => field.reset).map((field) => ({ path: field.id.split("."), value: undefined }))
      return { id: group.id, title: group.title, fields,
        preview: "Restore Defaults removes the saved values in this section. Launch overrides and other settings are kept.",
        reset: edits.length ? () => update(snapshot, edits) : undefined }
    }), local]
  })
  return { ...settings, refresh }
}

export function openCodePage(ctx: Plugin.Context, changed: () => void): LocalPage {
  return localCliPage({ version: ctx.app.version, env: process.env, themeMode: () => ctx.themeMode }, changed)
}

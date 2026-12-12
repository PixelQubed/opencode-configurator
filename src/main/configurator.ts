/**
 * The configurator's main-process work: reading every configuration document for a location, previewing and saving
 * changes as minimal JSONC edits, and keeping a history that can be rolled back safely.
 *
 * The window never names an arbitrary file. A save names a file, and the configurator writes it only when it is one
 * the server reads for that location, or would read if it existed: the global `opencode.json(c)` and `service.json`,
 * a project's `opencode.json(c)` or `.opencode/opencode.json(c)`, or a `$OPENCODE_CONFIG` file the server lists.
 * Managed (administrator) files and `$OPENCODE_CONFIG_CONTENT` are read-only.
 */
import { join, normalize } from "node:path"
import { changes as diffValues, parseJsonc, type Change } from "../shared/core/jsonc-edit"
import { applyMinimal } from "../core/list-edit"
import { type Json, type JsonObject, type JsonSchema, hasPlaceholder, sameJson, unmask, validate } from "../shared/core/options"
import { appliesFor } from "../core/applies"
import { diagnose } from "../core/diagnostics"
import { diffLines, redact } from "../core/diff"
import { record, rollbackPlan, trim } from "../core/history"
import { type ServerEntry, placeLayers } from "../core/layers"
import { valueAt } from "../core/merge"
import { availableModels } from "../core/models"
import { rulesOf } from "../core/permissions"
import { type ConfigSchema, configSchema } from "../core/schema"
import { maskDocument } from "../core/secrets"
import { SERVICE_FILE, SERVICE_SCHEMA } from "../core/service"
import type { AgentView, HistoryEntry, LayerView, McpActionResult, McpView, Preview, SaveResult, ServiceView, ShellView, Snapshot } from "../types"
import { ConcurrentEditError, type FileState, atomicWrite, readState, serialise } from "./files"
import type { Sidecar } from "./sidecar"

export interface ConfiguratorOptions {
  readonly sidecar: Pick<Sidecar, "openapi" | "version" | "config" | "models" | "agents" | "shells" | "projects" | "mcp" | "mcpAction">
  /** The global folder Desktop's environment points at; the server's own answer is preferred when it gives one. */
  readonly globalDir: string
  readonly managedDir: string
  readonly history: { get(): readonly HistoryEntry[]; set(next: readonly HistoryEntry[]): void }
  readonly now?: () => number
  readonly id?: () => string
}

/** A file a save may write: the path exactly as the server (or the global folder) names it. */
interface Target {
  readonly schema?: JsonSchema
  readonly service: boolean
  readonly path: string
}

export interface EditInput {
  readonly location: string
  readonly file: string
  /** The value the editor opened with (masked), or null when the file did not exist. */
  readonly base: Json | null
  /** The edited value (masked), or null to remove every setting. */
  readonly value: Json | null
  /** The file's hash when the editor opened it ("" when it did not exist). */
  readonly hash: string
}

const isObject = (value: unknown): value is JsonObject => Boolean(value) && typeof value === "object" && !Array.isArray(value)
const key = (path: string) => normalize(path).toLowerCase()
const message = (error: unknown) => (error instanceof Error ? error.message : String(error))
const pointer = (path: readonly string[]) => (path.length ? "/" + path.map((part) => part.replace(/~/g, "~0").replace(/\//g, "~1")).join("/") : "/")

export class Configurator {
  private schema?: ConfigSchema
  private schemaError = ""

  constructor(private readonly options: ConfiguratorOptions) {}

  /** Forgets the cached schema, so the next snapshot reads it again (after the server reconnects or restarts). */
  forgetSchema() {
    this.schema = undefined
  }

  /** The running server's schema, read again whenever its version differs from the cached one. */
  private async loadSchema(): Promise<ConfigSchema | undefined> {
    try {
      const version = await this.options.sidecar.version()
      if (this.schema && this.schema.version === version) return this.schema
      this.schema = configSchema(await this.options.sidecar.openapi(), version)
      this.schemaError = ""
    } catch (error) {
      this.schemaError = message(error)
    }
    return this.schema
  }

  private async globalDir(entries: readonly ServerEntry[]): Promise<string> {
    // The server lists the folders it read after their documents; the first one outside the managed folder is its
    // global folder ($OPENCODE_CONFIG_DIR replaces the default one).
    const managed = key(this.options.managedDir)
    const folder = entries.find((entry) => entry.type === "directory" && entry.path && !key(entry.path).startsWith(managed))
    return folder?.path ?? this.options.globalDir
  }

  async snapshot(location: string): Promise<Snapshot> {
    const sidecar = this.options.sidecar
    const settle = async <T>(run: () => Promise<T>, fallback: T): Promise<{ value: T; error: string }> => {
      try {
        return { value: await run(), error: "" }
      } catch (error) {
        return { value: fallback, error: message(error) }
      }
    }
    const [config, schema, models, agents, shells, projects, mcp] = await Promise.all([
      settle(() => sidecar.config(location || undefined), [] as unknown),
      this.loadSchema(),
      settle(() => sidecar.models(location || undefined), [] as unknown),
      settle(() => sidecar.agents(location || undefined), [] as unknown),
      settle(() => sidecar.shells(), [] as unknown),
      settle(() => sidecar.projects(), [] as { id: string; directory: string }[]),
      settle(() => sidecar.mcp(location || undefined), [] as unknown),
    ])
    const entries = Array.isArray(config.value) ? (config.value as ServerEntry[]) : []
    const globalDir = await this.globalDir(entries)
    const placed = placeLayers({ entries, globalDir, location, managedDir: this.options.managedDir })
    const root = schema?.root
    const layers: LayerView[] = []
    const raw: { file?: JsonObject; server?: JsonObject }[] = []
    for (const item of placed) {
      const state = item.path ? await readState(item.path) : undefined
      const parsed = state?.exists ? parseJsonc(state.text) : undefined
      const file = parsed?.value
      const editable = Boolean(item.path) && (item.kind === "global" || item.kind === "explicit" || item.kind === "project" || item.kind === "project-dir")
      const maskedFile = file ? maskDocument(file, root) : undefined
      raw.push({ file, server: item.server })
      layers.push({
        id: item.id,
        kind: item.kind,
        path: item.path,
        read: item.read,
        exists: item.path ? Boolean(state?.exists) : true,
        editable,
        ...(item.server ? { server: maskDocument(item.server, root).masked } : {}),
        ...(maskedFile ? { file: maskedFile.masked } : {}),
        secrets: maskedFile?.secrets.size ?? 0,
        parseError: parsed?.error ?? "",
        hash: state?.hash ?? "",
      })
    }
    const modelList = availableModels(models.value)
    const agentList = agentViews(agents.value)
    const shellList = shellViews(shells.value)
    const diagnostics = diagnose({
      layers: layers.map((layer, index) => ({ ...layer, file: raw[index]!.file, server: raw[index]!.server })),
      schema: root,
      models: modelList,
      agents: agentList,
      shells: shellList,
      serverOk: !config.error,
    })
    if (this.schemaError) diagnostics.unshift({ severity: "error", code: "schema-unavailable", params: { error: this.schemaError } })
    if (schema?.unresolved.length) diagnostics.push({ severity: "info", code: "schema-partial", params: { shapes: schema.unresolved.join(", ") } })
    return {
      at: (this.options.now ?? Date.now)(),
      server: { ok: !config.error, version: schema?.version ?? "", error: config.error },
      ...(schema ? { schema: { root: schema.root, version: schema.version, unresolved: schema.unresolved } } : {}),
      location,
      globalDir,
      layers,
      models: modelList,
      agents: agentList,
      shells: shellList,
      mcp: mcpViews(mcp.value),
      projects: projects.value,
      service: await this.service(globalDir),
      diagnostics,
    }
  }

  private async service(globalDir: string): Promise<ServiceView> {
    const path = join(globalDir, SERVICE_FILE)
    const state = await readState(path)
    const parsed = state.exists ? parseJsonc(state.text) : undefined
    const masked = parsed?.value ? maskDocument(parsed.value, SERVICE_SCHEMA) : undefined
    return { path, exists: state.exists, ...(masked ? { value: masked.masked } : {}), secrets: masked?.secrets.size ?? 0, parseError: parsed?.error ?? "", hash: state.hash }
  }

  /** The files a save may name for this location, each with the schema it is checked against. */
  private async targets(location: string): Promise<Map<string, Target>> {
    const sidecar = this.options.sidecar
    const projects = location ? await sidecar.projects() : []
    if (location && !projects.some((project) => key(project.directory) === key(location))) throw new Error("That project is not one the OpenCode server knows; nothing was written.")
    const entries = (await sidecar.config(location || undefined)) as ServerEntry[]
    const globalDir = await this.globalDir(Array.isArray(entries) ? entries : [])
    const placed = placeLayers({ entries: Array.isArray(entries) ? entries : [], globalDir, location, managedDir: this.options.managedDir })
    const schema = (await this.loadSchema())?.root
    const out = new Map<string, Target>()
    for (const item of placed) if (item.path && ["global", "explicit", "project", "project-dir"].includes(item.kind)) out.set(key(item.path), { schema, service: false, path: item.path })
    const service = join(globalDir, SERVICE_FILE)
    out.set(key(service), { schema: SERVICE_SCHEMA, service: true, path: service })
    return out
  }

  /**
   * Connects or disconnects one MCP server the server lists for the location, and reports its status afterwards.
   * Only the server's running state changes; configuration files are not touched.
   */
  async mcpAction(input: { location: string; name: string; action: "connect" | "disconnect" }): Promise<McpActionResult> {
    const sidecar = this.options.sidecar
    const status = async () => mcpViews(await sidecar.mcp(input.location || undefined)).find((server) => server.name === input.name)
    try {
      if (input.location && !(await sidecar.projects()).some((project) => key(project.directory) === key(input.location))) {
        return { ok: false, error: "That project is not one the OpenCode server knows." }
      }
      if (!(await status())) return { ok: false, error: "The server does not list that MCP server here. Save it first." }
      await sidecar.mcpAction(input.name, input.action, input.location || undefined)
      const server = await status()
      return { ok: true, error: "", ...(server ? { server } : {}) }
    } catch (error) {
      const server = await status().catch(() => undefined)
      return { ok: false, error: message(error), ...(server ? { server } : {}) }
    }
  }

  /** Plans a save without writing: the new text, its redacted diff and when it applies, or why it is refused. */
  private async plan(input: EditInput): Promise<{ preview: Preview; state?: FileState; text?: string; base?: Json; value?: Json }> {
    const refuse = (error: string): { preview: Preview } => ({ preview: { ok: false, error, diff: [], changes: 0, applies: [] } })
    let target: Target | undefined
    try {
      target = (await this.targets(input.location)).get(key(input.file))
    } catch (error) {
      return refuse(message(error))
    }
    if (!target) return refuse("That file is not one OpenCode reads for this location; nothing was written.")
    // The path the server listed, never the spelling the window sent: the match above ignores case, and on a
    // case-sensitive file system `OPENCODE.JSON` is another file.
    const state = await readState(target.path)
    if (state.hash !== input.hash) return refuse("The file changed since the editor read it. Reload to see the change, then edit again.")
    const current = state.exists ? parseJsonc(state.text) : { value: {} as JsonObject, error: "" }
    if (!current.value) return refuse(`The file cannot be parsed (${current.error}); fix it by hand first. Nothing was written.`)
    const { secrets } = maskDocument(current.value, target.schema)
    const base = input.base ?? {}
    const next = input.value ?? {}
    if (!isObject(base) || !isObject(next)) return refuse("A configuration document must be one JSON object.")
    const list: Change[] = []
    for (const change of diffValues(base, next)) {
      const value = change.value === undefined ? undefined : unmask(change.value, secrets, pointer(change.path))
      if (value !== undefined && hasPlaceholder(value)) return refuse(`A hidden value was moved to ${change.path.join(".")}; type it again there.`)
      list.push({ path: change.path, value })
    }
    if (list.length === 0) return { preview: { ok: true, error: "", diff: [], changes: 0, applies: [] } }
    const text = applyMinimal(state.text, list)
    const after = parseJsonc(text)
    if (!after.value) return refuse(`The edit would leave the file unreadable (${after.error}); nothing was written.`)
    const missed = unapplied(after.value, list)
    if (missed) return refuse(missed)
    if (target.schema) {
      const touched = list.map((change) => pointer(change.path))
      const blocking = validate(after.value, target.schema).issues.filter((issue) => !issue.undeclared && touched.some((at) => issue.path === at || issue.path.startsWith(`${at}/`) || at.startsWith(`${issue.path}/`)))
      if (blocking.length) return refuse(`Some values are not valid: ${blocking.slice(0, 4).map((issue) => `${issue.path} ${issue.message}`).join("; ")}.`)
    }
    const typed = maskDocument(after.value, target.schema).secrets.values()
    const hidden = [...secrets.values(), ...typed]
    const keys = [...new Set(list.map((change) => change.path[0]!))]
    return {
      preview: { ok: true, error: "", diff: diffLines(redact(state.text, hidden), redact(text, hidden)), changes: list.length, applies: appliesFor(keys, target.service) },
      state,
      text,
      base,
      value: next,
    }
  }

  async preview(input: EditInput): Promise<Preview> {
    return (await this.plan(input)).preview
  }

  save(input: EditInput): Promise<SaveResult> {
    return serialise(async () => {
      const planned = await this.plan(input)
      if (!planned.preview.ok || !planned.state || planned.text === undefined) return { ok: planned.preview.ok, error: planned.preview.error, applies: [] }
      try {
        await atomicWrite(planned.state, planned.text)
      } catch (error) {
        return { ok: false, error: error instanceof ConcurrentEditError ? `${error.message}; nothing was written. Reload and edit again.` : `Writing failed: ${message(error)}`, applies: [] }
      }
      const entry: HistoryEntry = { id: this.newId(), at: this.now(), file: planned.state.path, kind: "save", changes: record(planned.base, planned.value) }
      this.options.history.set(trim([entry, ...this.options.history.get()]))
      return { ok: true, error: "", applies: planned.preview.applies, entry }
    })
  }

  history(file: string): HistoryEntry[] {
    return this.options.history.get().filter((entry) => key(entry.file) === key(file))
  }

  /** Restores the values an earlier save replaced, if every one of them is still as that save left it. */
  rollback(input: { location: string; file: string; id: string }): Promise<SaveResult> {
    return serialise(async () => {
      const entry = this.options.history.get().find((item) => item.id === input.id && key(item.file) === key(input.file))
      if (!entry) return { ok: false, error: "That history entry no longer exists.", applies: [] }
      const target = (await this.targets(input.location)).get(key(input.file))
      if (!target) return { ok: false, error: "That file is not one OpenCode reads for this location; nothing was written.", applies: [] }
      const state = await readState(target.path)
      const current = state.exists ? parseJsonc(state.text) : { value: {} as JsonObject, error: "" }
      if (!current.value) return { ok: false, error: `The file cannot be parsed (${current.error}); nothing was rolled back.`, applies: [] }
      const masked = maskDocument(current.value, target.schema).masked
      const plan = rollbackPlan(entry, masked)
      if (plan.conflicts.length) return { ok: false, error: `These settings changed after that save, so it was not rolled back: ${plan.conflicts.join(", ")}.`, applies: [], skipped: plan.skipped }
      if (plan.changes.length === 0) return { ok: false, error: "Nothing in that save can be rolled back (it changed hidden values only).", applies: [], skipped: plan.skipped }
      const text = applyMinimal(state.text, plan.changes)
      const restored = parseJsonc(text).value
      if (!restored) return { ok: false, error: "The rollback would leave the file unreadable; nothing was written.", applies: [] }
      const missed = unapplied(restored, plan.changes)
      if (missed) return { ok: false, error: missed, applies: [] }
      try {
        await atomicWrite(state, text)
      } catch (error) {
        return { ok: false, error: `${message(error)}; nothing was written.`, applies: [] }
      }
      const after = maskDocument(restored, target.schema).masked
      const done: HistoryEntry = { id: this.newId(), at: this.now(), file: state.path, kind: "rollback", of: entry.id, changes: record(masked, after) }
      this.options.history.set(trim([done, ...this.options.history.get()]))
      const keys = [...new Set(plan.changes.map((change) => change.path[0]!))]
      return { ok: true, error: "", applies: appliesFor(keys, target.service), entry: done, skipped: plan.skipped }
    })
  }

  private now() {
    return (this.options.now ?? Date.now)()
  }

  private newId() {
    return this.options.id?.() ?? `${this.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
  }
}

function agentViews(data: unknown): AgentView[] {
  if (!Array.isArray(data)) return []
  return (data as Record<string, unknown>[]).flatMap((item) => {
    if (!item || typeof item.id !== "string") return []
    const model = isObject(item.model) && typeof item.model.providerID === "string" && typeof item.model.id === "string" ? item.model : undefined
    return [{
      id: item.id,
      name: typeof item.name === "string" ? item.name : item.id,
      mode: typeof item.mode === "string" ? item.mode : "",
      hidden: item.hidden === true,
      description: typeof item.description === "string" ? item.description : "",
      ...(model ? { model: { providerID: model.providerID as string, id: model.id as string, ...(typeof model.variant === "string" ? { variant: model.variant } : {}) } } : {}),
      permissions: rulesOf(item.permissions),
    }]
  })
}

function shellViews(data: unknown): ShellView[] {
  if (!Array.isArray(data)) return []
  return (data as Record<string, unknown>[]).flatMap((item) => (item && typeof item.name === "string" && typeof item.path === "string" ? [{ name: item.name, path: item.path, acceptable: item.acceptable !== false }] : []))
}

const MCP_STATUSES = new Set<McpView["status"]>(["connected", "pending", "disabled", "failed", "needs_auth"])

function mcpViews(data: unknown): McpView[] {
  if (!Array.isArray(data)) return []
  return data.flatMap((item) => {
    const record = item as { name?: unknown; status?: { status?: unknown; error?: unknown } }
    if (typeof record?.name !== "string") return []
    const status = record.status?.status
    const error = record.status?.error
    return [{ name: record.name, status: MCP_STATUSES.has(status as McpView["status"]) ? (status as McpView["status"]) : "unknown", ...(typeof error === "string" && error ? { error } : {}) }]
  })
}

/** A JSONC edit can hit the first occurrence of a key while the last still determines its value. */
function unapplied(after: JsonObject, list: readonly Change[]): string {
  const missed = list.filter(change => !sameJson(valueAt(after, change.path), change.value))
  if (!missed.length) return ""
  const paths = missed.map(change => change.path.join(".")).join(", ")
  return `The edit would not take effect for ${paths}. Check the file for duplicate keys. Nothing was written.`
}

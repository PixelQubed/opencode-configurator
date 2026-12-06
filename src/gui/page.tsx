/**
 * The Configuration settings page: a scope (global, or a project the server knows), the file to edit in that scope,
 * sections of settings generated from the server's schema, and a save bar that previews every change before it is
 * written. Read-only views show the documents the server reads, diagnostics and the history of saves.
 */
import { For, Show, createEffect, createMemo, createSignal, onMount, type JSX } from "solid-js"
import type { Context } from "@opencode/plugin/gui"
import { type PlacedRule, rulesOf, withDraft } from "../core/permissions"
import { SERVICE_SCHEMA } from "../core/service"
import { type Issue, type Json, type JsonObject, validate } from "../shared/core/options"
import type { Diagnostic, HistoryEntry, Preview, Snapshot } from "../types"
import { valueAt } from "../core/merge"
import { buildIndex } from "../core/search"
import { Field, type FormEnv, JsonField, Sec, SectionFields } from "./form"
import { humanise, layerName, layerValues, originOf, show } from "./format"
import { openInspection } from "./inspect"
import { Toolbar } from "./toolbar"
import { pointer } from "../shared/gui/option-fields"
import type { Model, Target } from "./model"
import { EffectiveRules, RuleTester, ruleSources } from "./rules"
import { ModelCatalogue } from "./catalogue"

type T = (key: string, params?: Record<string, unknown>) => string

/** The settings each section shows; any setting the schema declares that no section names is under Other. */
export const SECTIONS = {
  general: ["update", "share", "username", "timezone", "automations", "snapshots", "enterprise", "worktree", "instructions"],
  models: ["model", "providers"],
  agents: ["default_agent", "agents"],
  permissions: ["permissions", "policies"],
  mcp: ["mcp"],
  skills: ["skills", "commands", "references", "plugins"],
  context: ["compaction", "tool_output", "media", "watcher", "warming", "formatter", "lsp"],
  server: ["shell"],
  experimental: ["experimental", "websearch"],
} as const satisfies Record<string, readonly string[]>

/** The page's tabs. Each groups several of the sections above under headings, as the native settings pages do. */
type Section = "general" | "models" | "agents" | "permissions" | "extensions" | "files" | "diagnostics" | "history"
const NAMED = new Set<string>(Object.values(SECTIONS).flat())

/** The tab each group of settings is on. */
const TAB: Record<keyof typeof SECTIONS, Section> = {
  general: "general", context: "general", server: "general", experimental: "general",
  models: "models", agents: "agents", permissions: "permissions", mcp: "extensions", skills: "extensions",
}
const PLACE = new Map<string, { tab: Section; group: string }>(
  (Object.entries(SECTIONS) as [keyof typeof SECTIONS, readonly string[]][]).flatMap(([group, keys]) => keys.map((key) => [key, { tab: TAB[group], group }] as const)),
)
/** Where a top-level setting is shown; settings no group names are under General › Other settings. */
const placeOf = (key: string) => PLACE.get(key) ?? { tab: "general" as Section, group: "other" }

/** Opens the tab, then scrolls to the setting (or the nearest one above it the form shows), opening what holds it. */
function reveal(path: readonly string[]) {
  let frames = 0
  const find = () => {
    const anchors = [...document.querySelectorAll<HTMLElement>("[data-path]")]
    for (let length = path.length; length > 0; length--) {
      const wanted = pointer(path.slice(0, length))
      const found = anchors.find((element) => element.dataset.path === wanted)
      if (found) return found
    }
    return undefined
  }
  const attempt = () => {
    const target = find()
    if (!target) {
      if (++frames < 12) requestAnimationFrame(attempt)
      return
    }
    for (let parent = target.parentElement; parent; parent = parent.parentElement) if (parent instanceof HTMLDetailsElement) parent.open = true
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    target.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" })
    target.tabIndex = -1
    target.focus({ preventScroll: true })
    target.setAttribute("data-flash", "")
    setTimeout(() => target.removeAttribute("data-flash"), 2200)
  }
  requestAnimationFrame(attempt)
}

export function ConfigurationPage(props: { ctx: Context; model: Model; target?: string }) {
  const { ctx, model } = props
  const ui = ctx.ui
  const t = ctx.t as T
  const initialSection = (): Section => {
    const wanted = props.target
    if (wanted === "agents" || wanted === "permissions" || wanted === "diagnostics") return wanted
    if (wanted === "mcp") return "extensions"
    return "general"
  }
  const [section, setSection] = createSignal<Section>(initialSection())
  onMount(() => {
    model.follow()
    void model.refresh()
  })

  const snapshot = () => model.snapshot()
  const root = () => snapshot()?.schema?.root
  const target = () => model.target()
  const draft = () => model.valueOf(target())
  const issues = createMemo((): readonly Issue[] => (root() && target() ? validate(draft(), root()).issues : []))
  const values = createMemo(() => (snapshot() && target() ? layerValues(snapshot()!, target()!.file, draft()) : undefined))

  const env: FormEnv = {
    ctx,
    snapshot,
    issues,
    saved: () => target()?.saved,
    service: false,
    mcpAction: (name, action) => model.mcpAction(name, action),
    origin: (path) => {
      const found = values()
      return found && snapshot() ? originOf(t, snapshot()!, found.values, found.at, path) : undefined
    },
    inspect: (path, schema, name) => {
      const found = values()
      const origin = found && snapshot() ? originOf(t, snapshot()!, found.values, found.at, path) : undefined
      if (!found || !origin || !snapshot()) return
      openInspection(ctx, {
        name,
        path,
        schema,
        snapshot: snapshot()!,
        values: found.values,
        at: found.at,
        origin,
        modified: JSON.stringify(valueAt(draft(), path)) !== JSON.stringify(valueAt(target()?.saved, path)),
        edit: (layer) => {
          model.choose(layer.id)
          requestAnimationFrame(() => reveal(path))
        },
      })
    },
    rulesContext: (path, list) => {
      const file = target()?.file
      if (!file || path.some((part) => /^\d+$/.test(part))) return undefined
      const sources = ruleSources(env, file, draft(), path, list)
      return sources ? { list: sources } : undefined
    },
  }
  const set = (key: string, value: Json | undefined) => {
    const current = target()
    if (current) model.set(current, [key], value)
  }
  const other = createMemo(() => Object.keys(root()?.properties ?? {}).filter((key) => !key.startsWith("$") && !NAMED.has(key)))
  const unknown = createMemo(() => Object.keys(draft()).filter((key) => !key.startsWith("$") && root() && !root()!.properties?.[key]))
  const errors = () => (snapshot()?.diagnostics ?? []).filter((item) => item.severity !== "info").length
  /** Every setting the schema describes, and any key in the file the schema does not know. */
  const entries = createMemo(() => {
    const schema = root()
    if (!schema) return []
    const known = buildIndex(schema, (key) => humanise(key))
    return [...known, ...unknown().map((key) => ({ path: [key], title: key, key, description: "" }))]
  })
  const where = (path: readonly string[]) => {
    const place = placeOf(path[0]!)
    return `${t(`section.${place.tab}`)} · ${t(`group.${place.group}`)}`
  }
  const jump = (path: readonly string[]) => {
    setSection(placeOf(path[0]!).tab)
    reveal(path)
  }

  const tabs = (): { value: Section; label: string; count?: number }[] => [
    { value: "general", label: t("section.general") },
    { value: "models", label: t("section.models") },
    { value: "agents", label: t("section.agents") },
    { value: "permissions", label: t("section.permissions") },
    { value: "extensions", label: t("section.extensions") },
    { value: "files", label: t("section.files") },
    { value: "diagnostics", label: t("section.diagnostics"), count: snapshot()?.diagnostics.length },
    { value: "history", label: t("section.history") },
  ]

  /** Content that edits the chosen file, or why it cannot: no file, a parse error, or no schema. */
  const editable = (content: () => JSX.Element) => (
    <Show when={target()} fallback={<p class="cfg-empty">{t("file.none")}</p>}>
      {(current) => (
        <Show when={!current().parseError} fallback={<p class="cfg-banner" data-tone="danger">{t("file.parse", { error: current().parseError })}</p>}>
          <Show when={root()} fallback={<p class="cfg-banner" data-tone="warn">{t("schema.unavailable")}</p>}>
            {content()}
          </Show>
        </Show>
      )}
    </Show>
  )
  /** The generated rows of some of the file's settings. */
  const fields = (keys: readonly string[]) => <SectionFields env={env} root={root()!} keys={keys} value={draft()} set={set} />

  return (
    <ui.SettingsLayout
      title={t("title")}
      description={t("description")}
      actions={
        <ui.Button size="small" variant="ghost" icon="refresh" busy={model.loading()} onClick={() => void model.refresh()}>
          {t("refresh")}
        </ui.Button>
      }
    >
      <div class="cfg-page">
        <Show when={model.error()}>
          <p class="cfg-banner" data-tone="danger">{t("server.unavailable", { error: model.error() })}</p>
        </Show>
        <Show when={snapshot()} fallback={<div class="cfg-empty"><ui.Loader />{t("loading")}</div>}>
          {(current) => (
            <>
              <Show when={!current().server.ok}>
                <p class="cfg-banner" data-tone="danger">{t("server.unavailable", { error: current().server.error })}</p>
              </Show>
              <Show when={current().schema?.unresolved.length}>
                <p class="cfg-banner" data-tone="warn">{t("schema.partial", { shapes: current().schema!.unresolved.join(", ") })}</p>
              </Show>
              <Toolbar ctx={ctx} model={model} snapshot={current()} entries={entries()} where={where} jump={jump} />
              <div class="cfg-body">
                <Tabs ctx={ctx} value={section()} items={tabs()} change={setSection} errors={errors()} />
                <div class="cfg-section" role="tabpanel" aria-label={tabs().find((tab) => tab.value === section())?.label}>
                  {(() => {
                    switch (section()) {
                      case "general":
                        return (
                          <>
                            {editable(() => (
                              <>
                                <Sec title={t("group.general")}>{fields(SECTIONS.general)}</Sec>
                                <Sec title={t("group.context")}>{fields(SECTIONS.context)}</Sec>
                                <Sec title={t("group.server")}>{fields(SECTIONS.server)}</Sec>
                                <Sec title={t("group.experimental")}>{fields(SECTIONS.experimental)}</Sec>
                                <Show when={other().length > 0 || unknown().length > 0}>
                                  <Sec title={t("group.other")}>
                                    <Show when={other().length > 0}>{fields(other())}</Show>
                                    <Unknown ctx={ctx} env={env} keys={unknown()} value={draft()} set={set} />
                                  </Sec>
                                </Show>
                              </>
                            ))}
                            <ServiceEditor ctx={ctx} model={model} />
                          </>
                        )
                      case "models":
                        return (
                          <>
                            {editable(() => (
                              <Sec title={t("group.models")} description={ctx.plural("model.count", current().models.length)}>
                                {fields(SECTIONS.models)}
                              </Sec>
                            ))}
                            <Sec title={t("catalogue.title")} description={t("catalogue.intro")}>
                              <ModelCatalogue ctx={ctx} models={current().models} />
                            </Sec>
                          </>
                        )
                      case "agents":
                        return editable(() => <Sec title={t("group.agents")}>{fields(SECTIONS.agents)}</Sec>)
                      case "permissions":
                        return editable(() => (
                          <>
                            <Sec title={t("group.permissions")}>{fields(SECTIONS.permissions)}</Sec>
                            <PermissionsExtra ctx={ctx} env={env} model={model} snapshot={current()} draft={draft()} />
                          </>
                        ))
                      case "extensions":
                        return editable(() => (
                          <>
                            <Sec title={t("group.mcp")}>{fields(SECTIONS.mcp)}</Sec>
                            <Sec title={t("group.skills")}>{fields(SECTIONS.skills)}</Sec>
                          </>
                        ))
                      case "files":
                        return (
                          <>
                            <Sec title={t("group.sources")} description={t("sources.intro")}>
                              <Sources ctx={ctx} snapshot={current()} />
                            </Sec>
                            <Show when={target() && !target()!.parseError}>
                              <Sec title={t("group.json")} description={t("json.intro")}>
                                <div class="cfg-card cfg-pad">
                                  <JsonField ctx={ctx} label={t("group.json")} value={draft()} rows={24} set={(next) => model.put(target()!, next && typeof next === "object" && !Array.isArray(next) ? (next as JsonObject) : {})} />
                                </div>
                              </Sec>
                            </Show>
                          </>
                        )
                      case "diagnostics":
                        return <Diagnostics ctx={ctx} snapshot={current()} />
                      case "history":
                        return <History ctx={ctx} model={model} />
                    }
                  })()}
                </div>
              </div>
              <Show when={target()}>{(file) => <SaveBar ctx={ctx} model={model} target={file()} />}</Show>
            </>
          )}
        </Show>
      </div>
    </ui.SettingsLayout>
  )
}

/** Pill tabs, as the native settings tabs; arrow keys move between them. */
function Tabs(props: { ctx: Context; value: Section; items: readonly { value: Section; label: string; count?: number }[]; change: (value: Section) => void; errors: number }) {
  const t = props.ctx.t as T
  return (
    <div
      class="cfg-tabs"
      role="tablist"
      aria-label={t("section.list")}
      onKeyDown={(event) => {
        const buttons = Array.from(event.currentTarget.querySelectorAll("button"))
        const index = buttons.indexOf(event.target as HTMLButtonElement)
        if (index < 0 || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return
        event.preventDefault()
        const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + buttons.length) % buttons.length
        const root = event.currentTarget
        buttons[next]?.click()
        requestAnimationFrame(() => root.querySelectorAll("button")[next]?.focus())
      }}
    >
      <For each={props.items}>
        {(item) => (
          <button type="button" role="tab" aria-selected={item.value === props.value} tabIndex={item.value === props.value ? 0 : -1} onClick={() => props.change(item.value)}>
            {item.label}
            <Show when={item.count}>
              <span class="cfg-count" data-tone={item.value === "diagnostics" && props.errors > 0 ? "warn" : undefined}>{item.count}</span>
            </Show>
          </button>
        )}
      </For>
    </div>
  )
}

/** Settings in the file that this server's schema does not declare: kept, and editable as JSON. */
function Unknown(props: { ctx: Context; env: FormEnv; keys: readonly string[]; value: JsonObject; set: (key: string, value: Json | undefined) => void }) {
  const t = props.ctx.t as T
  return (
    <Show when={props.keys.length > 0}>
      <div class="cfg-card">
        <For each={props.keys}>
          {(key) => (
            <div class="cfg-row" data-wide="" data-path={pointer([key])}>
              <div class="cfg-row-text">
                <span class="cfg-label cfg-mono">{key}</span>
                <span class="cfg-issue" data-tone="warn">{t("field.unknown")}</span>
              </div>
              <div class="cfg-row-control">
                <JsonField ctx={props.ctx} label={key} value={props.value[key]} set={(next) => props.set(key, next)} />
              </div>
            </div>
          )}
        </For>
      </div>
    </Show>
  )
}

/** All files' top-level rules joined, each agent's list as the server evaluates it, and a tester. */
function PermissionsExtra(props: { ctx: Context; env: FormEnv; model: Model; snapshot: Snapshot; draft: JsonObject }) {
  const t = props.ctx.t as T
  const sources = () => (props.model.target() ? ruleSources(props.env, props.model.target()!.file, props.draft, ["permissions"]) ?? [] : [])
  /** Each agent's whole list as the server evaluates it, with the edited file's unsaved rules in place of its saved ones. */
  const agents = createMemo(() => {
    const target = props.model.target()
    const at = target ? props.snapshot.layers.findIndex((layer) => layer.editable && layer.path === target.file) : -1
    const saved = props.snapshot.layers.map((layer) => (layer.read ? layer.server ?? {} : {}) as JsonObject)
    const agentRules = (document: JsonObject | undefined, id: string) => {
      const agents = document?.agents
      const entry = agents && typeof agents === "object" && !Array.isArray(agents) ? (agents as JsonObject)[id] : undefined
      return rulesOf(entry && typeof entry === "object" && !Array.isArray(entry) ? (entry as JsonObject).permissions : undefined)
    }
    return props.snapshot.agents.map((agent) => {
      const placed =
        at >= 0
          ? withDraft({
              list: agent.permissions,
              top: saved.map((document) => rulesOf(document.permissions)),
              own: saved.map((document) => agentRules(document, agent.id)),
              at,
              draftTop: rulesOf(props.draft.permissions),
              draftOwn: agentRules(props.draft, agent.id),
            })
          : undefined
      const rules: PlacedRule[] = placed ?? agent.permissions.map((rule) => ({ rule, origin: "server" as const }))
      return { id: agent.id, name: agent.name, rules, placed: Boolean(placed) || at < 0, draft: rules.some((item) => item.origin === "draft") }
    })
  })
  return (
    <>
      <Sec title={t("rules.effective")} description={t("rules.effective.intro")}>
        <div class="cfg-card cfg-pad">
          <EffectiveRules ctx={props.ctx} sources={sources()} />
        </div>
      </Sec>
      <Show when={props.snapshot.agents.length > 0}>
        <Sec title={t("rules.tester")}>
        <div class="cfg-card cfg-pad">
          <RuleTester ctx={props.ctx} agents={agents().map((agent) => ({ id: agent.id, name: agent.name, permissions: agent.rules.map((item) => item.rule) }))} />
          {/* Keyed by id, so an open list stays open while rules are edited. */}
          <For each={agents().map((agent) => agent.id)}>
            {(id) => {
              const agent = () => agents().find((item) => item.id === id)!
              return (
                <details class="cfg-entry">
                  <summary>
                    <span class="cfg-entry-name">{t("rules.agent.title", { name: agent().name, count: agent().rules.length })}</span>
                    <Show when={agent().draft}>
                      <span class="cfg-tag" data-tone="info">{t("rules.agent.unsaved")}</span>
                    </Show>
                    <Show when={!agent().placed}>
                      <span class="cfg-muted cfg-entry-summary">{t("rules.agent.unplaced")}</span>
                    </Show>
                  </summary>
                  <div class="cfg-entry-body">
                    <EffectiveRules
                      ctx={props.ctx}
                      sources={agent().rules.map((item, index) => ({ rule: item.rule, index: item.position ?? index, where: item.origin === "server" ? agent().name : item.origin === "draft" ? t("rules.agent.draft") : t("rules.agent.saved"), mine: item.origin !== "server" }))}
                    />
                  </div>
                </details>
              )
            }}
          </For>
        </div>
        </Sec>
      </Show>
    </>
  )
}

/** The service's own file: a form of its own, saved separately. */
function ServiceEditor(props: { ctx: Context; model: Model }) {
  const t = props.ctx.t as T
  const target = () => props.model.service()
  const value = () => props.model.valueOf(target())
  const issues = createMemo(() => validate(value(), SERVICE_SCHEMA).issues)
  const env: FormEnv = {
    ctx: props.ctx,
    snapshot: () => props.model.snapshot(),
    issues,
    saved: () => target()?.saved,
    service: true,
    origin: () => undefined,
  }
  return (
    <Show when={target()}>
      {(current) => (
        <Sec title={t("service.title")} description={t("service.intro")}>
          <p class="cfg-meta cfg-mono">{current().file}</p>
          <Show when={!current().parseError} fallback={<p class="cfg-banner" data-tone="danger">{t("service.parse", { error: current().parseError })}</p>}>
            <div class="cfg-card">
              <Field env={env} schema={SERVICE_SCHEMA} path={[]} name="service" value={value()} bare onChange={(next) => props.model.put(current(), (next ?? {}) as JsonObject)} />
            </div>
            <SaveBar ctx={props.ctx} model={props.model} target={current()} />
          </Show>
        </Sec>
      )}
    </Show>
  )
}

/** Unsaved changes in one file: discard, or review the exact change and save it. */
function SaveBar(props: { ctx: Context; model: Model; target: Target }) {
  const ui = props.ctx.ui
  const t = props.ctx.t as T
  const draft = () => props.model.valueOf(props.target)
  const count = () => {
    const base = props.target.saved ?? {}
    return countChanges(base, draft())
  }
  const name = () => props.target.file.split(/[\\/]/).slice(-2).join("/")
  return (
    <Show when={props.model.dirty(props.target)}>
      <div class="cfg-savebar" role="region" aria-label={t("save.title", { file: name() })}>
        <Show
          when={!props.model.stale(props.target)}
          fallback={
            <>
              <span class="cfg-grow" data-tone="warn">{t("save.stale", { file: name() })}</span>
              <ui.Button size="small" variant="neutral" onClick={() => props.model.discard(props.target)}>
                {t("save.reload")}
              </ui.Button>
            </>
          }
        >
          <span class="cfg-grow">{props.ctx.plural("save.changes", count(), { file: name() })}</span>
          <ui.Button size="small" variant="ghost" onClick={() => props.model.discard(props.target)}>
            {t("save.discard")}
          </ui.Button>
          <ui.Button size="small" variant="contrast" icon="check" onClick={() => void review(props.ctx, props.model, props.target)}>
            {t("save.review")}
          </ui.Button>
        </Show>
      </div>
    </Show>
  )
}

/** How many settings differ, counting leaves of objects. */
function countChanges(a: Json | undefined, b: Json | undefined): number {
  const isObject = (value: Json | undefined): value is JsonObject => Boolean(value) && typeof value === "object" && !Array.isArray(value)
  if (isObject(a) && isObject(b)) return [...new Set([...Object.keys(a), ...Object.keys(b)])].reduce((sum, key) => sum + countChanges(a[key], b[key]), 0)
  return JSON.stringify(a) === JSON.stringify(b) ? 0 : 1
}

/** Shows the main process's preview of a save (diff and when it applies), and saves on confirmation. */
async function review(ctx: Context, model: Model, target: Target) {
  const t = ctx.t as T
  const preview = await model.preview(target)
  const name = target.file.split(/[\\/]/).slice(-2).join("/")
  if (!preview.ok) {
    ctx.toast.show({ title: t("save.refused", { error: preview.error }), variant: "error", duration: 12_000 })
    return
  }
  ctx.dialogs.open((dialog) => {
    const ui = ctx.ui
    const [saving, setSaving] = createSignal(false)
    const confirm = async () => {
      setSaving(true)
      const result = await model.save(target)
      setSaving(false)
      dialog.close()
      ctx.toast.show(
        result.ok
          ? { title: t("save.done", { file: name }), description: result.applies.map((note) => t(`applies.${note.applies}`, { keys: note.keys.join(", ") })).join(" "), variant: "success", duration: 10_000 }
          : { title: t("save.refused", { error: result.error }), variant: "error", duration: 12_000 },
      )
    }
    return (
      <ui.Dialog
        title={t("save.title", { file: name })}
        description={target.file}
        size="large"
        footer={
          <>
            <ui.Button variant="ghost" onClick={() => dialog.close()}>
              {t("cancel")}
            </ui.Button>
            <ui.Button variant="contrast" busy={saving()} disabled={saving()} onClick={() => void confirm()}>
              {saving() ? t("save.saving") : t("save.confirm")}
            </ui.Button>
          </>
        }
      >
        <div class="cfg-preview">
          <For each={preview.applies}>
            {(note) => (
              <p class="cfg-banner" data-tone={note.applies === "live" ? "info" : "warn"}>
                {t(`applies.${note.applies}`, { keys: note.keys.join(", ") })}
              </p>
            )}
          </For>
          <h4 class="cfg-heading">{t("save.diff")}</h4>
          <Diff ctx={ctx} preview={preview} />
        </div>
      </ui.Dialog>
    )
  })
}

function Diff(props: { ctx: Context; preview: Preview }) {
  const t = props.ctx.t as T
  return (
    <Show when={props.preview.diff.some((line) => line.kind === "add" || line.kind === "remove")} fallback={<p class="cfg-muted">{t("save.diff.none")}</p>}>
      <pre class="cfg-diff" aria-label={t("save.diff")}>
        <For each={props.preview.diff}>
          {(line) => (
            <div data-kind={line.kind}>
              <span aria-hidden="true">{line.kind === "add" ? "+" : line.kind === "remove" ? "−" : line.kind === "gap" ? "⋯" : " "}</span>
              {line.kind === "gap" ? "" : line.text}
            </div>
          )}
        </For>
      </pre>
    </Show>
  )
}

/** The documents the server reads for this scope, in order. */
function Sources(props: { ctx: Context; snapshot: Snapshot }) {
  const t = props.ctx.t as T
  return (
    <div class="cfg-card cfg-pad">
      <ol class="cfg-sources">
        <For each={props.snapshot.layers}>
          {(layer) => (
            <li data-read={layer.read ? "" : undefined}>
              <div class="cfg-source-head">
                <span class="cfg-label">{layerName(t, layer)}</span>
                <span class="cfg-tag" data-tone={layer.read ? "success" : layer.exists ? "warn" : undefined}>
                  {layer.read ? t("sources.read") : layer.exists ? t("sources.ignored") : t("sources.missing")}
                </span>
                <Show when={!layer.editable}>
                  <span class="cfg-tag">{t("sources.readonly")}</span>
                </Show>
                <Show when={layer.secrets > 0}>
                  <span class="cfg-tag" data-tone="info">{props.ctx.plural("file.secrets", layer.secrets)}</span>
                </Show>
              </div>
              <span class="cfg-mono cfg-muted">{layer.path || layer.id}</span>
              <Show when={layer.server && Object.keys(layer.server).length}>
                <span class="cfg-muted">{Object.keys(layer.server!).join(", ")}</span>
              </Show>
            </li>
          )}
        </For>
      </ol>
    </div>
  )
}

function diagnosticText(t: T, snapshot: Snapshot, item: Diagnostic): string {
  const params: Record<string, unknown> = { ...(item.params ?? {}) }
  const by = snapshot.layers.find((layer) => layer.id === params.by)
  if (by) params.by = layerName(t, by)
  const text = t(`diag.${item.code}`, params)
  return text === `diag.${item.code}` ? item.code : text
}

/** Read-only findings: invalid or ignored settings, permission conflicts, unavailable models. */
function Diagnostics(props: { ctx: Context; snapshot: Snapshot }) {
  const t = props.ctx.t as T
  const layer = (id?: string) => props.snapshot.layers.find((item) => item.id === id)
  return (
    <Show when={props.snapshot.diagnostics.length > 0} fallback={<p class="cfg-empty">{t("diag.none")}</p>}>
      <ul class="cfg-card cfg-diagnostics">
        <For each={props.snapshot.diagnostics}>
          {(item) => (
            <li data-severity={item.severity}>
              <span class="cfg-tag" data-tone={item.severity === "error" ? "danger" : item.severity === "warning" ? "warn" : "info"}>{t(`diag.${item.severity}`)}</span>
              <div class="cfg-grow">
                <p class="cfg-prose">{diagnosticText(t, props.snapshot, item)}</p>
                <p class="cfg-muted">
                  <Show when={layer(item.layer)}>{(found) => <span>{layerName(t, found())} · </span>}</Show>
                  <Show when={item.path}>
                    <span class="cfg-mono">{item.path}</span>
                  </Show>
                </p>
              </div>
            </li>
          )}
        </For>
      </ul>
    </Show>
  )
}

/** Saves made from this page for the edited file, newest first, each with a rollback. */
function History(props: { ctx: Context; model: Model }) {
  const ui = props.ctx.ui
  const t = props.ctx.t as T
  const [entries, setEntries] = createSignal<HistoryEntry[]>([])
  const file = () => props.model.target()?.file
  const load = async () => setEntries(file() ? await props.model.history(file()!).catch(() => []) : [])
  // Reload when the file or what the server reports changes (a save or rollback elsewhere).
  createEffect(() => {
    void file()
    void props.model.snapshot()
    void load()
  })
  const time = (at: number) => new Date(at).toLocaleString(props.ctx.locale.locale())
  const rollback = async (entry: HistoryEntry) => {
    const target = props.model.target()
    if (!target) return
    const ok = await new Promise<boolean>((resolve) => {
      let settled = false
      props.ctx.dialogs.open((dialog) => {
        const finish = (value: boolean) => {
          if (!settled) (settled = true), resolve(value)
          dialog.close()
        }
        return (
          <ui.Dialog
            title={t("history.confirm.title")}
            size="normal"
            footer={
              <>
                <ui.Button variant="ghost" onClick={() => finish(false)}>
                  {t("cancel")}
                </ui.Button>
                <ui.Button variant="contrast" onClick={() => finish(true)}>
                  {t("history.rollbackButton")}
                </ui.Button>
              </>
            }
          >
            <p class="cfg-prose">{t("history.confirm.description")}</p>
          </ui.Dialog>
        )
      })
    })
    if (!ok) return
    const result = await props.model.rollback(target.file, entry.id)
    props.ctx.toast.show(
      result.ok
        ? { title: t("history.done"), description: result.skipped?.length ? t("history.skipped", { paths: result.skipped.join(", ") }) : undefined, variant: "success" }
        : { title: t("save.refused", { error: result.error }), variant: "error", duration: 12_000 },
    )
    await load()
  }
  return (
    <Sec description={t("history.intro")}>
      <Show when={entries().length > 0} fallback={<p class="cfg-empty cfg-card">{t("history.none")}</p>}>
        <div class="cfg-card cfg-pad">
        <ol class="cfg-history">
          <For each={entries()}>
            {(entry) => (
              <li>
                <div class="cfg-source-head">
                  <span class="cfg-label">{entry.kind === "save" ? t("history.save") : t("history.rollback")}</span>
                  <span class="cfg-muted">{time(entry.at)}</span>
                  <span class="cfg-spacer" />
                  <Show when={entry.kind === "save" && !entries().some((later) => later.kind === "rollback" && later.of === entry.id)}>
                    <ui.Button size="small" variant="ghost" icon="arrow-undo-down" onClick={() => void rollback(entry)}>
                      {t("history.rollbackButton")}
                    </ui.Button>
                  </Show>
                </div>
                <ul class="cfg-changes">
                  <For each={entry.changes}>
                    {(change) => (
                      <li>
                        <span class="cfg-mono">{change.path.join(".")}</span>{" "}
                        <span class="cfg-muted">
                          {change.secret
                            ? t("history.secret")
                            : `${change.before === undefined ? t("history.added") : show(change.before, 60)} → ${change.after === undefined ? t("history.removed") : show(change.after, 60)}`}
                        </span>
                      </li>
                    )}
                  </For>
                </ul>
              </li>
            )}
          </For>
        </ol>
        </div>
      </Show>
    </Sec>
  )
}


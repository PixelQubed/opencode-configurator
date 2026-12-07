/**
 * A form generated from the server's configuration schema. Each setting gets the control its schema calls for, its
 * description, where its value comes from (default, set here, inherited, overridden, set later) with the value in
 * effect, a reset that removes it from this file, and its validation messages. Settings the form cannot show
 * faithfully get a JSON field, so nothing is out of reach.
 *
 * Specialised controls: model references (model picker with reasoning variants), ordered permission rules, named
 * collections (agents, providers, MCP servers, commands), unions (a choice of forms, or a `type` that selects one),
 * the default agent and the shell.
 *
 * Row layout, list and map editors adapted from OpenCode Extension Manager (src/gui/schema-form.tsx, MIT).
 */
import { For, Index, Show, createEffect, createMemo, createSignal, createUniqueId, untrack, type JSX } from "solid-js"
import type { Context } from "@opencode/plugin/gui"
import { alternatives, discriminator } from "../core/schema"
import { type Issue, type Json, type JsonObject, type JsonSchema, MASK, isSecret, validate } from "../shared/core/options"
import { fieldKind, hiddenProperty, parseMixed, pointer, same } from "../shared/gui/option-fields"
import type { Snapshot, McpActionResult } from "../types"
import { type Origin, describe, humanise, optionLabel, show } from "./format"
import { Select } from "./select"
import { ModelPicker, isModelSchema } from "./models"
import { AgentFacts, McpControls, McpStatusTag, ModelFacts } from "./catalogue"
import { type RuleSource, RulesEditor, isRulesSchema } from "./rules"

type T = (key: string, params?: Record<string, unknown>) => string

export interface FormEnv {
  readonly ctx: Context
  readonly snapshot: () => Snapshot | undefined
  /** Validation issues of the whole draft. */
  readonly issues: () => readonly Issue[]
  /** Where the value at a document path comes from; undefined where that is not known. */
  readonly origin: (path: readonly string[]) => Origin | undefined
  /** The file as saved (masked), for marking changed settings. */
  readonly saved: () => JsonObject | undefined
  /** Editing service.json: no layers, no specialised configuration controls. */
  readonly service: boolean
  /** Every file's rules at a path in reading order, with `list` as this file's; for marking rules that never apply. */
  readonly rulesContext?: (path: readonly string[], list: readonly Json[]) => { readonly list: readonly RuleSource[] } | undefined
  /** Opens where a setting's value comes from: every file's part in it and why the value in effect is in effect. */
  readonly inspect?: (path: readonly string[], schema: JsonSchema, label: string) => void
  /** Connects or disconnects a saved MCP server (configuration pages only). */
  readonly mcpAction?: (name: string, action: "connect" | "disconnect") => Promise<McpActionResult>
}

export interface FieldProps {
  readonly env: FormEnv
  readonly schema: JsonSchema
  /** The document path; array items appear as their index. */
  readonly path: readonly string[]
  readonly name: string
  readonly label?: string
  readonly required?: boolean
  readonly value: Json | undefined
  readonly onChange: (next: Json | undefined) => void
  /** Inside a list: where the value comes from is the list's own. */
  readonly inList?: boolean
  /** The control alone, without the row around it (a union's chosen form). */
  readonly bare?: boolean
  /** Properties not to show, such as a union's `type` selector. */
  readonly hide?: ReadonlySet<string>
  /** The body of a named entry (an agent, a provider): settings it does not set fold under "More settings". */
  readonly entry?: boolean
}

const isObject = (value: Json | undefined): value is JsonObject => Boolean(value) && typeof value === "object" && !Array.isArray(value)
const typeOf = (schema: JsonSchema) => (Array.isArray(schema.type) ? schema.type.filter((item) => item !== "null") : schema.type ? [schema.type] : [])
const sentence = (text: string) => (/[.!?:)]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`)

/** A typical value for a typed setting (`examples` in its schema), shown under it and as its placeholder. */
export const exampleOf = (schema: JsonSchema | undefined): string | undefined => {
  const first = Array.isArray(schema?.examples) ? schema!.examples[0] : undefined
  return typeof first === "string" || typeof first === "number" ? String(first) : undefined
}

/** The opencode.ai page that documents a setting, when there is one. */
const docsOf = (schema: JsonSchema): string | undefined => {
  const url = schema["x-cfg-docs"]
  return typeof url === "string" && url.startsWith("https://opencode.ai/docs/") ? url : undefined
}

/** A copy of an object with one key set, or removed when `value` is undefined. */
export function withKey(object: Json | undefined, key: string, value: Json | undefined): JsonObject {
  const next: JsonObject = isObject(object) ? { ...object } : {}
  if (value === undefined) delete next[key]
  else next[key] = value
  return next
}

/** A value to start a new setting with, by its schema. */
export function initial(schema: JsonSchema): Json {
  if (schema.default !== undefined) return schema.default
  if (schema.const !== undefined) return schema.const as Json
  if (schema.enum?.length) return schema.enum[0]!
  const options = alternatives(schema)
  if (options.length > 1) return initial(options[0]!)
  const type = typeOf(schema)[0]
  if (type === "boolean") return false
  if (type === "number" || type === "integer") return schema.minimum ?? 0
  if (type === "string") return ""
  if (type === "array") return []
  if (type === "object") {
    const out: JsonObject = {}
    for (const [key, property] of Object.entries(schema.properties ?? {})) {
      if (property.const !== undefined) out[key] = property.const as Json
      else if ((schema.required ?? []).includes(key)) out[key] = initial(property)
    }
    return out
  }
  return null
}

/** Which control a setting gets. */
type Kind =
  | "boolean" | "enum" | "number" | "integer" | "string" | "mixed" | "list" | "map"
  | "object" | "model" | "rules" | "agent" | "shell" | "collection" | "items" | "union" | "json"

function kindOf(props: FieldProps): Kind {
  const { schema, path, env } = props
  if (!env.service && path.length === 1 && path[0] === "default_agent") return "agent"
  if (!env.service && path.length === 1 && path[0] === "shell") return "shell"
  if (!env.service && isModelSchema(schema)) return "model"
  if (isRulesSchema(schema)) return "rules"
  const base = fieldKind(schema)
  if (base !== "json") return base
  const options = alternatives(schema)
  if (options.length > 1) return "union"
  const types = typeOf(schema)
  if (types.length === 1 && types[0] === "object" && !Object.keys(schema.properties ?? {}).length && schema.additionalProperties && typeof schema.additionalProperties === "object") return "collection"
  if (types.length === 1 && types[0] === "array" && schema.items) return "items"
  return "json"
}

/** One setting, by its schema. */
export function Field(props: FieldProps): JSX.Element {
  // A union of one form (such as "text or nothing") is that form.
  const single = () => {
    const options = alternatives(props.schema)
    return (props.schema.anyOf || props.schema.oneOf) && options.length === 1 ? { ...options[0]!, description: props.schema.description ?? options[0]!.description } : undefined
  }
  return (
    <Show when={single()} fallback={<Dispatch {...props} />} keyed>
      {(schema) => <Dispatch {...props} schema={schema} />}
    </Show>
  )
}

function Dispatch(props: FieldProps): JSX.Element {
  const kind = createMemo(() => kindOf(props))
  return (
    <>
      {(() => {
        switch (kind()) {
          case "object":
            return <Group {...props} />
          case "collection":
            return <Collection {...props} />
          case "items":
            return <Items {...props} />
          case "union":
            return <Union {...props} />
          default:
            return <Row {...props} kind={kind()} />
        }
      })()}
    </>
  )
}

/** The label, origin, help and issues of a setting, around its control. */
function Shell(props: FieldProps & { control: JSX.Element; wide?: boolean; group?: boolean; labelFor?: string }) {
  const ui = props.env.ctx.ui
  const t = props.env.ctx.t as T
  const label = () => props.label ?? props.schema.title ?? humanise(props.name)
  const key = () => (label() !== props.name && !/^\d+$/.test(props.name) ? props.name : undefined)
  const at = () => pointer(props.path)
  const mine = () => props.env.issues().filter((issue) => (props.group ? issue.path === at() : issue.path === at() || issue.path.startsWith(`${at()}/`)))
  const origin = () => (props.inList ? undefined : props.env.origin(props.path))
  const changed = () => !props.inList && !same(props.value, valueIn(props.env.saved(), props.path))
  const help = () => {
    const parts: string[] = []
    if (props.schema.deprecated) parts.push(t("field.deprecated"))
    if (props.schema.description) parts.push(sentence(props.schema.description))
    const limits: string[] = []
    // The schema states the integer bounds of a plain number too (±2^53 − 1); those are no limit worth showing.
    const real = (value: number | undefined): value is number => value !== undefined && Math.abs(value) < Number.MAX_SAFE_INTEGER
    if (real(props.schema.minimum)) limits.push(`≥ ${props.schema.minimum}`)
    if (real(props.schema.maximum)) limits.push(`≤ ${props.schema.maximum}`)
    if (limits.length) parts.push(t("field.range", { range: limits.join(", ") }))
    if (props.schema.default !== undefined && !origin()) parts.push(t("field.default", { value: show(props.schema.default) }))
    return parts.join(" ")
  }
  return (
    <div class={props.group ? "cfg-group" : "cfg-row"} data-cfg-path={at()} data-wide={props.wide ? "" : undefined} data-changed={changed() ? "" : undefined}>
      <div class={props.group ? "cfg-group-head" : "cfg-row-text"}>
        <label class="cfg-label" for={props.labelFor}>
          {/* The setting's key in the file and where its value comes from are the title's own tooltip; a click opens
              the full inspection. */}
          <Show when={origin() || key()} fallback={label()}>
            <TitleTip t={t} ui={ui} text={label()} name={key()} origin={origin()} schema={props.schema} path={props.path} onInspect={origin() && props.env.inspect ? () => props.env.inspect!(props.path, props.schema, label()) : undefined} />
          </Show>
          <Show when={!props.inList && docsOf(props.schema)}>
            {(url) => (
              <ui.Tooltip value={t("field.docs.tip")}>
                <span class="cfg-docs">
                  <ui.IconButton icon="help" size="small" variant="ghost-muted" label={t("field.docs", { name: label() })} onClick={(event) => (event.preventDefault(), props.env.ctx.system.openExternal(url()))} />
                </span>
              </ui.Tooltip>
            )}
          </Show>
          {/* Shown while the pointer is over the setting or focus is inside it (styles.ts). */}
          <span class="cfg-tags">
            <Show when={props.required}>
              <span class="cfg-tag" data-tone="warn">{t("field.required")}</span>
            </Show>
            <Show when={changed()}>
              <ui.Tooltip value={t("state.modified.help")}>
                <span class="cfg-tag" data-tone="accent" tabIndex={0} aria-label={t("state.modified.help")}>{t("state.modified")}</span>
              </ui.Tooltip>
            </Show>
          </span>
        </label>
        <Show when={help()}>
          <span class="cfg-help">{help()}</span>
        </Show>
        <Show when={!props.group && exampleOf(props.schema) && (typeof props.schema["x-cfg-key"] === "string" ? `${props.schema["x-cfg-key"]}: ${exampleOf(props.schema)}` : exampleOf(props.schema))}>
          {(example) => (
            <span class="cfg-help cfg-example">
              {t("field.example")} <code class="cfg-mono">{example()}</code>
            </span>
          )}
        </Show>
        {/* Where the value comes from when that is not this file (the key itself is in the title's tooltip). */}
        <Show when={origin()}>{(found) => <OriginNote t={t} origin={found()} />}</Show>
        <Show when={props.value === MASK}>
          <span class="cfg-help">{t("field.hidden")}</span>
        </Show>
        <For each={mine()}>
          {(issue) => (
            <span class="cfg-issue" data-tone={issue.undeclared ? "warn" : undefined} role="alert">
              {issue.undeclared ? `${issue.path}: ${t("field.unknown")}` : issue.message}
            </span>
          )}
        </For>
      </div>
      <div class={props.group ? "cfg-group-body" : "cfg-row-control"}>
        {props.control}
        <Show when={!props.group}>
          <Reset {...props} label={label()} />
        </Show>
      </div>
    </div>
  )
}

function Reset(props: FieldProps & { label: string }) {
  const ui = props.env.ctx.ui
  const t = props.env.ctx.t as T
  return (
    // Hidden, not removed, while nothing is set: controls stay aligned from row to row.
    <span class="cfg-reset" data-idle={props.value === undefined ? "" : undefined}>
      <ui.Tooltip value={t("field.reset")}>
        <ui.IconButton icon="reset" size="small" variant="ghost" label={t("field.resetNamed", { name: props.label })} disabled={props.value === undefined} onClick={() => props.onChange(undefined)} />
      </ui.Tooltip>
    </span>
  )
}

const valueIn = (root: Json | undefined, path: readonly string[]): Json | undefined => {
  let current = root
  for (const key of path) {
    if (Array.isArray(current)) current = current[Number(key)]
    else if (isObject(current)) current = current[key]
    else return undefined
  }
  return current
}

/** The tag a setting's origin shows: the six states of the brief, plus "adds" and "set later" for what they cannot say. */
export type Badge = "default" | "unset" | "configured" | "inherited" | "overridden" | "adds" | "elsewhere"
export const badgeOf = (origin: Origin, schema: JsonSchema): Badge => (origin.state === "default" ? (schema.default !== undefined ? "default" : "unset") : origin.state)

/** What a setting's origin means, in a sentence or two: where the value comes from, and what is assumed. */
export function storyOf(t: T, o: Origin, schema: JsonSchema, path: readonly string[]): string {
  const effective = o.effective === undefined ? t("state.nothing") : describe(o.effective)
  const by = o.byNames.join(", ")
  const from = o.fromNames.join(", ")
  const parts: string[] = []
  if (o.state === "default") parts.push(schema.default !== undefined ? t("state.default.value", { value: show(schema.default) }) : t("state.unset.help"))
  else if (o.state === "configured") parts.push(t("state.configured.help"))
  else if (o.state === "overridden") parts.push(t("state.overridden.help", { by, value: effective }))
  else if (o.state === "inherited") parts.push(t("state.inherited.help", { from, value: effective }))
  else if (o.state === "elsewhere") parts.push(t("state.elsewhere.help", { by, value: effective }))
  else parts.push([...o.fromNames, ...o.byNames].length ? t("state.adds.help", { others: [...o.fromNames, ...o.byNames].join(", ") }) : t("state.adds.alone"))
  // A setting inside a group replaced whole (such as `experimental`) follows that group, not its own key.
  if (o.rule.kind === "last" && o.unit.length > 0 && o.unit.length < path.length && o.state !== "default") parts.push(t("state.unit", { unit: o.unit.join(".") }))
  if (!o.rule.verified && o.state !== "default") parts.push(t("state.assumed"))
  return parts.join(" ")
}

/**
 * A setting's title, with a small box on hover or focus: its key as written in the file, then where its value comes
 * from (the state, such as "Configured" or "Inherited", over the whole story). A click opens the inspection where the
 * page offers it.
 */
function TitleTip(props: { t: T; ui: Context["ui"]; text: string; name?: string; origin?: Origin; schema: JsonSchema; path: readonly string[]; onInspect?: () => void }) {
  const badge = () => (props.origin ? badgeOf(props.origin, props.schema) : undefined)
  const tone = () => (badge() ? ({ default: undefined, unset: undefined, configured: "info", overridden: "warn", inherited: "accent", adds: "info", elsewhere: "warn" } as const)[badge()!] : undefined)
  const story = () => (props.origin ? storyOf(props.t, props.origin, props.schema, props.path) : "")
  const state = () => (badge() ? props.t(`state.${badge()}`) : "")
  const tip = () => (
    <span class="cfg-tip">
      <Show when={props.name}>
        <code class="cfg-mono cfg-tip-key">{props.name}</code>
      </Show>
      <Show when={state()}>
        <span class="cfg-tip-state" data-tone={tone()}>{state()}</span>
        <span>{story()}</span>
      </Show>
    </span>
  )
  const spoken = () => [props.text, props.name, state(), props.onInspect ? props.t("state.inspect") : story()].filter(Boolean).join(". ")
  return (
    <props.ui.Tooltip value={tip()}>
      {props.onInspect ? (
        <button type="button" class="cfg-title" data-action="" aria-haspopup="dialog" aria-label={spoken()} onClick={(event) => (event.preventDefault(), props.onInspect!())}>
          {props.text}
        </button>
      ) : (
        <span class="cfg-title" tabIndex={0} aria-label={spoken()}>
          {props.text}
        </span>
      )}
    </props.ui.Tooltip>
  )
}

/** The value in effect, in words, when it is not this file's own. */
function OriginNote(props: { t: T; origin: Origin }) {
  const text = () => {
    const o = props.origin
    const value = o.effective === undefined ? props.t("state.nothing") : describe(o.effective)
    const note =
      o.state === "overridden" ? props.t("state.overridden.help", { by: o.byNames.join(", "), value })
      : o.state === "inherited" ? props.t("state.inherited.help", { from: o.fromNames.join(", "), value })
      : o.state === "elsewhere" ? props.t("state.elsewhere.help", { by: o.byNames.join(", "), value })
      : ""
    return note && !o.rule.verified ? `${note} ${props.t("state.assumed")}` : note
  }
  return (
    <Show when={text()}>
      <span class="cfg-origin" data-state={props.origin.state}>{text()}</span>
    </Show>
  )
}

/** A setting with one control. */
function Row(props: FieldProps & { kind: Kind }) {
  const ui = props.env.ctx.ui
  const t = props.env.ctx.t as T
  const id = createUniqueId()
  const label = () => props.label ?? props.schema.title ?? humanise(props.name)
  const invalid = () => props.env.issues().some((issue) => issue.path === pointer(props.path) || issue.path.startsWith(`${pointer(props.path)}/`))
  /** What applies while this setting is not set here, as a placeholder. */
  const fallback = (): Json | undefined => {
    const origin = props.inList ? undefined : props.env.origin(props.path)
    return origin?.effective !== undefined && props.value === undefined ? origin.effective : props.schema.default
  }
  /** The value that applies when there is one; otherwise an example of what to type. */
  const placeholder = () => (fallback() !== undefined ? show(fallback()) : exampleOf(props.schema) ? t("field.placeholder", { value: exampleOf(props.schema) }) : t("field.unset"))
  const secret = () => isSecret(props.name, props.schema)
  const set = props.onChange

  const control = (): JSX.Element => {
    switch (props.kind) {
      case "boolean":
        return <ui.Switch label={label()} hideLabel checked={props.value === undefined ? fallback() === true : props.value === true} onChange={(next) => set(next)} />
      case "enum": {
        const options = (props.schema.enum ?? []).map((option) => ({ value: JSON.stringify(option), label: optionLabel(option, props.schema["x-cfg-labels"]) }))
        return (
          <Select
            ui={ui}
            label={label()}
            value={props.value === undefined ? undefined : JSON.stringify(props.value)}
            placeholder={fallback() !== undefined ? `${t("field.unset")} (${optionLabel(fallback(), props.schema["x-cfg-labels"])})` : t("field.unset")}
            options={options}
            invalid={invalid()}
            onChange={(next) => set(JSON.parse(next) as Json)}
          />
        )
      }
      case "number":
      case "integer":
        return (
          <input
            id={id}
            class="cfg-input"
            type="number"
            inputMode={props.kind === "integer" ? "numeric" : "decimal"}
            step={props.kind === "integer" ? 1 : "any"}
            min={props.schema.minimum}
            max={props.schema.maximum}
            value={typeof props.value === "number" ? String(props.value) : ""}
            placeholder={placeholder()}
            aria-invalid={invalid()}
            onChange={(event) => {
              const raw = event.currentTarget.value.trim()
              const number = Number(raw)
              set(raw === "" ? undefined : Number.isFinite(number) ? number : raw)
            }}
          />
        )
      case "mixed":
        return (
          <input id={id} class="cfg-input" spellcheck={false} value={props.value === undefined ? "" : String(props.value)} placeholder={placeholder()} aria-invalid={invalid()} onChange={(event) => set(parseMixed(event.currentTarget.value))} />
        )
      case "string":
        return (
          <input
            id={id}
            class="cfg-input"
            type={secret() && props.value !== MASK ? "password" : "text"}
            autocomplete="off"
            spellcheck={false}
            value={typeof props.value === "string" ? props.value : ""}
            placeholder={placeholder()}
            aria-invalid={invalid()}
            onChange={(event) => set(event.currentTarget.value === "" ? undefined : event.currentTarget.value)}
          />
        )
      case "list":
        return (
          <Fold ctx={props.env.ctx} on={foldable()} count={Array.isArray(props.value) ? props.value.length : 0}>
            <ListEditor ctx={props.env.ctx} id={id} label={label()} example={exampleOf(props.schema)} schema={props.schema.items!} value={Array.isArray(props.value) ? props.value : []} invalid={invalid()} set={(next) => set(next.length ? next : undefined)} />
          </Fold>
        )
      case "map":
        return (
          <Fold ctx={props.env.ctx} on={foldable()} count={isObject(props.value) ? Object.keys(props.value).length : 0}>
          <MapEditor
            ctx={props.env.ctx}
            id={id}
            label={label()}
            example={exampleOf(props.schema)}
            keyExample={typeof props.schema["x-cfg-key"] === "string" ? props.schema["x-cfg-key"] : undefined}
            schema={props.schema.additionalProperties as JsonSchema}
            value={isObject(props.value) ? props.value : {}}
            invalid={invalid()}
            set={(next) => set(Object.keys(next).length ? next : undefined)}
          />
          </Fold>
        )
      case "model":
        return <ModelPicker ctx={props.env.ctx} label={label()} value={props.value} models={props.env.snapshot()?.models ?? []} set={set} />
      case "rules":
        return <RulesEditor env={props.env} path={props.path} schema={props.schema} value={Array.isArray(props.value) ? props.value : []} set={(next) => set(next.length || props.value !== undefined ? next : undefined)} />
      case "agent": {
        const agents = () => (props.env.snapshot()?.agents ?? []).filter((agent) => agent.mode !== "subagent" && !agent.hidden)
        const options = () => {
          // "Build", not "Build (build)": the ID is shown only when the name says something else.
          const list = agents().map((agent) => ({ value: agent.id, label: agent.name.toLowerCase() === agent.id.toLowerCase() ? optionLabel(agent.name) : `${agent.name} (${agent.id})` }))
          return typeof props.value === "string" && !list.some((item) => item.value === props.value) ? [...list, { value: props.value, label: props.value }] : list
        }
        return <Select ui={ui} label={label()} value={typeof props.value === "string" ? props.value : undefined} placeholder={`${t("agent.none")}${fallback() !== undefined ? ` (${show(fallback())})` : ""}`} options={options()} onChange={(next) => set(next)} />
      }
      case "shell": {
        const options = () => {
          const list = (props.env.snapshot()?.shells ?? []).map((shell) => ({ value: shell.name, label: shell.acceptable ? `${shell.name} — ${shell.path}` : `${shell.name} (${t("shell.unusable")})` }))
          return typeof props.value === "string" && !list.some((item) => item.value === props.value) ? [...list, { value: props.value, label: props.value }] : list
        }
        return <Select ui={ui} label={label()} value={typeof props.value === "string" ? props.value : undefined} placeholder={`${t("shell.default")}${fallback() !== undefined ? ` (${show(fallback())})` : ""}`} options={options()} onChange={(next) => set(next)} />
      }
      default:
        return <JsonField ctx={props.env.ctx} label={label()} value={props.value} set={set} />
    }
  }

  /** An MCP server's arguments, environment and headers fold away when there are many, so the server's other settings stay in view. */
  const foldable = () => !props.inList && !props.env.service && props.path[0] === "mcp" && props.path.length > 3
  const wide = () => ["list", "map", "rules", "json", "model"].includes(props.kind)
  return (
    <Show when={!props.bare} fallback={<div class="cfg-bare">{control()}</div>}>
      <Shell {...props} control={control()} wide={wide()} labelFor={["number", "integer", "string", "mixed"].includes(props.kind) ? id : undefined} />
    </Show>
  )
}

/** A list or map that folds away once it has more than a few entries; open by default when it has few. Only when `on`. */
function Fold(props: { ctx: Context; on: boolean; count: number; children: JSX.Element }) {
  return (
    <Show when={props.on} fallback={props.children}>
      <details class="cfg-fold" ref={(element) => { element.open = props.count <= 3 }}>
        <summary>{props.ctx.plural("field.fold", props.count)}</summary>
        {props.children}
      </details>
    </Show>
  )
}

/** What an entry is about, always in front: an agent's model, description, mode and prompt; a server's command or address. */
const ENTRY_KEYS = new Set(["model", "description", "mode", "prompt", "type", "command", "url", "template", "name"])

/** An object with declared settings: its own heading, then a row per setting. */
export function Group(props: FieldProps) {
  // Keyed by name: new [key, schema] pairs on each change would rebuild every row (closing open entries).
  const keys = () =>
    Object.entries(props.schema.properties ?? {})
      .filter(([key, property]) => !props.hide?.has(key) && !hiddenProperty(key, property, isObject(props.value) ? props.value[key] : undefined))
      .map(([key]) => key)
  /*
   * In an entry's body, what the entry sets (and what it must set) comes first and the rest folds away. Which is which
   * is decided when the entry opens: a setting given a value then stays where it is, so focus does not jump.
   */
  const first = untrack(() => new Set(keys().filter((key) => ENTRY_KEYS.has(key) || (isObject(props.value) && props.value[key] !== undefined) || (props.schema.required ?? []).includes(key))))
  const shown = () => (props.entry ? keys().filter((key) => first.has(key)) : keys())
  const folded = () => (props.entry ? keys().filter((key) => !first.has(key)) : [])
  const row = (key: string) => (
    <Field
      env={props.env}
      schema={props.schema.properties![key]!}
      path={[...props.path, key]}
      name={key}
      required={(props.schema.required ?? []).includes(key)}
      value={isObject(props.value) ? props.value[key] : undefined}
      inList={props.inList}
      onChange={(next) => {
        const object = withKey(props.value, key, next)
        // An object left empty is removed, so nothing is written for it.
        props.onChange(Object.keys(object).length || (props.bare && props.value !== undefined) ? object : undefined)
      }}
    />
  )
  const body = () => (
    <div class="cfg-rows">
      <For each={shown()}>{row}</For>
      <Show when={folded().length > 0}>
        <details class="cfg-more">
          <summary>{props.env.ctx.plural("field.more", folded().length)}</summary>
          <div class="cfg-rows">
            <For each={folded()}>{row}</For>
          </div>
        </details>
      </Show>
    </div>
  )
  return (
    <Show when={!props.bare} fallback={body()}>
      <Shell {...props} group control={body()} />
    </Show>
  )
}

/** Named entries the owner chooses (agents, providers, MCP servers, commands): one expandable block each. */
function Collection(props: FieldProps) {
  const ui = props.env.ctx.ui
  const t = props.env.ctx.t as T
  const item = () => props.schema.additionalProperties as JsonSchema
  const [name, setName] = createSignal("")
  const entries = () => (isObject(props.value) ? Object.entries(props.value) : [])
  const listId = createUniqueId()
  /** Names the server already knows here, so a built-in agent or a connected provider can be overridden. */
  const known = (): string[] => {
    const snapshot = props.env.snapshot()
    if (!snapshot || props.inList) return []
    const at = props.path.join(".")
    if (at === "agents") return snapshot.agents.map((agent) => agent.id)
    if (at === "providers") return [...new Set(snapshot.models.map((model) => model.providerID))]
    const provider = providerOf()
    if (provider) return snapshot.models.filter((model) => model.providerID === provider).map((model) => model.modelID)
    return []
  }
  /** For `providers.<id>.models`, the provider; the server's facts are shown beside each of its models. */
  const providerOf = () => (props.path.length === 3 && props.path[0] === "providers" && props.path[2] === "models" ? props.path[1] : undefined)
  const serverModel = (key: string) => {
    const provider = providerOf()
    if (!provider) return undefined
    const entry = isObject(props.value) ? props.value[key] : undefined
    const id = isObject(entry) && typeof entry.modelID === "string" ? entry.modelID : key
    return props.env.snapshot()?.models.find((model) => model.providerID === provider && model.modelID === id)
  }
  const isMcp = () => !props.inList && !props.env.service && props.path.join(".") === "mcp.servers"
  const mcpServer = (key: string) => props.env.snapshot()?.mcp.find((server) => server.name === key)
  const missing = () => known().filter((key) => !entries().some(([existing]) => existing === key))
  const update = (key: string, next: Json | undefined) => props.onChange(withKey(props.value, key, next))
  /** The entry just created, which opens so its settings are in front of the person who made it. */
  const [added, setAdded] = createSignal("")
  const add = (key = name().trim()) => {
    if (!key || entries().some(([existing]) => existing === key)) return
    setAdded(key)
    update(key, initial(item()))
    setName("")
  }
  /** A copy under a free name. Masked secrets are not copied: the placeholder is not the secret, and saving it would write the placeholder. */
  const duplicate = (key: string) => {
    let copy = `${key}-copy`
    for (let n = 2; entries().some(([existing]) => existing === copy); n++) copy = `${key}-copy-${n}`
    let dropped = 0
    const clean = (value: Json): Json | undefined => {
      if (value === MASK) return (dropped++, undefined)
      if (Array.isArray(value)) return value.map((entry) => clean(entry) ?? null)
      if (isObject(value)) return Object.fromEntries(Object.entries(value).flatMap(([k, v]) => { const next = clean(v); return next === undefined ? [] : [[k, next]] }))
      return value
    }
    const value = isObject(props.value) ? props.value[key] : undefined
    setAdded(copy)
    update(copy, (value === undefined ? initial(item()) : clean(value)) ?? {})
    if (dropped) props.env.ctx.toast.show({ title: props.env.ctx.plural("field.duplicate.secrets", dropped), variant: "default", duration: 8_000 })
  }
  const isAgents = () => !props.inList && !props.env.service && props.path.join(".") === "agents"
  const agentOf = (key: string) => props.env.snapshot()?.agents.find((agent) => agent.id === key)
  const remove = (key: string) => {
    const next = withKey(props.value, key, undefined)
    props.onChange(Object.keys(next).length ? next : undefined)
  }
  const rename = (from: string, to: string) => {
    const key = to.trim()
    if (!key || key === from || entries().some(([existing]) => existing === key)) return
    props.onChange(Object.fromEntries(entries().map(([k, v]) => [k === from ? key : k, v])))
  }
  /** An entry's kind (an MCP server's type, an agent's mode) as a tag, then its main facts in a line. */
  const kind = (value: Json) => {
    if (!isObject(value)) return undefined
    const key = ["type", "mode"].find((name) => typeof value[name] === "string")
    return key ? optionLabel(value[key], item().properties?.[key]?.["x-cfg-labels"]) : undefined
  }
  const summary = (value: Json) => {
    if (!isObject(value)) return show(value, 60)
    return ["model", "description", "command", "url", "template"]
      .filter((key) => value[key] !== undefined)
      .map((key) => show(value[key], 48))
      .join(" · ")
  }
  const control = (
    <div class="cfg-collection">
      <Show when={entries().length === 0}>
        <p class="cfg-muted">{t("field.entries.none")}</p>
      </Show>
      {/* Keyed by name, so an entry stays open while it is edited (each edit makes new entry values). */}
      <For each={entries().map(([key]) => key)}>
        {(key) => {
          const value = () => (isObject(props.value) ? props.value[key] : undefined) as Json
          return (
          <details class="cfg-entry" ref={(element) => { if (added() === key) (element.open = true, setAdded("")) }}>
            <summary>
              <span class="cfg-entry-name">{key}</span>
              <Show when={kind(value())}>{(text) => <span class="cfg-tag">{text()}</span>}</Show>
              <span class="cfg-muted cfg-entry-summary">{summary(value())}</span>
              <Show when={isMcp()}>
                <McpStatusTag ctx={props.env.ctx} server={mcpServer(key)} />
              </Show>
              <ui.IconButton icon="copy" size="small" variant="ghost" label={t("field.duplicateEntry", { key })} onClick={(event) => (event.preventDefault(), duplicate(key))} />
              <ui.IconButton icon="trash" size="small" variant="ghost" label={t("field.removeEntry", { key })} onClick={(event) => (event.preventDefault(), remove(key))} />
            </summary>
            <div class="cfg-entry-body">
              <Show when={isMcp() && props.env.mcpAction}>
                <McpControls
                  ctx={props.env.ctx}
                  server={mcpServer(key)}
                  dirty={!same(value(), valueIn(props.env.saved(), [...props.path, key]))}
                  act={(action) => props.env.mcpAction!(key, action)}
                />
              </Show>
              <Show when={providerOf()}>
                <ModelFacts ctx={props.env.ctx} model={serverModel(key)} />
              </Show>
              <Show when={isAgents()}>
                <AgentFacts ctx={props.env.ctx} agent={agentOf(key)} />
              </Show>
              {/* The settings this entry sets first, the rest behind "More settings", then its name. */}
              <Field env={props.env} schema={item()} path={[...props.path, key]} name={key} value={value()} inList={props.inList} bare entry onChange={(next) => update(key, next ?? {})} />
              <div class="cfg-row">
                <div class="cfg-row-text">
                  <span class="cfg-label">{t("field.entryName")}</span>
                </div>
                <div class="cfg-row-control">
                  <input class="cfg-input cfg-mono" value={key} aria-label={t("field.mapKey", { name: key })} onChange={(event) => rename(key, event.currentTarget.value)} />
                </div>
              </div>
            </div>
          </details>
          )
        }}
      </For>
      <div class="cfg-add">
        <input
          class="cfg-input cfg-mono"
          list={listId}
          value={name()}
          placeholder={typeof props.schema["x-cfg-key"] === "string" ? t("field.mapNew.example", { value: props.schema["x-cfg-key"] }) : t("field.mapNew")}
          aria-label={t("field.mapNew")}
          onInput={(event) => setName(event.currentTarget.value)}
          onKeyDown={(event) => event.key === "Enter" && add()}
        />
        <datalist id={listId}>
          <For each={missing()}>{(key) => <option value={key} />}</For>
        </datalist>
        <ui.Button size="small" variant="ghost" icon="plus-small" disabled={!name().trim() || entries().some(([existing]) => existing === name().trim())} onClick={() => add()}>
          {t("field.add")}
        </ui.Button>
      </div>
      {/* What the server already knows here and this file does not set: a line of its own, then one pill each. */}
      <Show when={missing().length > 0}>
        <div class="cfg-known" role="group" aria-label={t("field.entries.server")}>
          <p class="cfg-muted">{t("field.entries.server")}</p>
          <div class="cfg-pills">
            <For each={missing()}>
              {(key) => (
                <button type="button" class="cfg-pill" aria-label={t("field.entries.customise", { key })} onClick={() => add(key)}>
                  <span aria-hidden="true">+</span>
                  {key}
                </button>
              )}
            </For>
          </div>
        </div>
      </Show>
    </div>
  )
  return (
    <Show when={!props.bare} fallback={control}>
      <Shell {...props} wide control={control} />
    </Show>
  )
}

/** A list of objects or of several forms (plugins, policies): one card per item, in order. */
function Items(props: FieldProps) {
  const ui = props.env.ctx.ui
  const t = props.env.ctx.t as T
  const label = () => props.label ?? props.schema.title ?? humanise(props.name)
  const list = () => (Array.isArray(props.value) ? props.value : [])
  const write = (next: Json[]) => props.onChange(next.length || props.value !== undefined ? next : undefined)
  const update = (index: number, next: Json | undefined) => {
    const copy = [...list()]
    if (next === undefined) copy.splice(index, 1)
    else copy[index] = next
    write(copy)
  }
  const move = (index: number, by: number) => {
    const copy = [...list()]
    const [item] = copy.splice(index, 1)
    copy.splice(index + by, 0, item!)
    write(copy)
  }
  const control = (
    <div class="cfg-items">
      {/* By position, so editing an item keeps its row (and focus). */}
      <Index each={list()}>
        {(item, index) => (
          <div class="cfg-item">
            <div class="cfg-item-head">
              <span class="cfg-muted">{index + 1}</span>
              <span class="cfg-spacer" />
              <ui.IconButton icon="arrow-up" size="small" variant="ghost" label={t("field.moveUp")} disabled={index === 0} onClick={() => move(index, -1)} />
              <ui.IconButton icon="chevron-down" size="small" variant="ghost" label={t("field.moveDown")} disabled={index === list().length - 1} onClick={() => move(index, 1)} />
              <ui.IconButton icon="trash" size="small" variant="ghost" label={t("field.removeItem", { name: label(), index: index + 1 })} onClick={() => update(index, undefined)} />
            </div>
            <Field env={props.env} schema={props.schema.items!} path={[...props.path, String(index)]} name={String(index)} value={item()} inList bare onChange={(next) => update(index, next ?? initial(props.schema.items!))} />
          </div>
        )}
      </Index>
      <div>
        <ui.Button size="small" variant="ghost" icon="plus-small" onClick={() => write([...list(), initial(props.schema.items!)])}>
          {t("field.addItem")}
        </ui.Button>
      </div>
    </div>
  )
  return (
    <Show when={!props.bare} fallback={control}>
      <Shell {...props} wide control={control} />
    </Show>
  )
}

/** The form an alternative takes, for choosing between them. */
function formLabel(t: T, schema: JsonSchema, index: number): string {
  const kind = fieldKind(schema)
  if (kind === "boolean" || (kind === "enum" && schema.enum?.every((item) => typeof item === "boolean"))) return t("field.variant.boolean")
  if (kind === "enum" && schema.enum?.length === 1) return optionLabel(schema.enum[0], schema["x-cfg-labels"])
  if (kind === "string" || kind === "enum") return t("field.variant.string")
  if (kind === "number" || kind === "integer") return t("field.variant.number")
  if (kind === "list" || typeOf(schema)[0] === "array") return t("field.variant.list")
  if (kind === "map" || (typeOf(schema)[0] === "object" && !schema.properties)) return t("field.variant.map")
  if (typeOf(schema)[0] === "object") return t("field.variant.object")
  return t("field.variant.other", { index: index + 1 })
}

/** The alternative a value fits best. */
function fitting(value: Json | undefined, options: readonly JsonSchema[]): number {
  if (value === undefined) return -1
  let best = -1
  let fewest = Infinity
  options.forEach((option, index) => {
    const issues = validate(value, option).issues.filter((issue) => !issue.undeclared).length
    if (issues < fewest) (fewest = issues), (best = index)
  })
  return best
}

/** A setting with several forms: a choice of form (or of `type`), then the chosen form's own controls. */
function Union(props: FieldProps) {
  const ui = props.env.ctx.ui
  const t = props.env.ctx.t as T
  const options = () => alternatives(props.schema)
  const tagged = () => discriminator(props.schema)
  const index = createMemo(() => {
    const tag = tagged()
    if (tag && isObject(props.value)) {
      const found = tag.options.findIndex((option) => option.value === (props.value as JsonObject)[tag.key])
      if (found >= 0) return options().indexOf(tag.options[found]!.schema) >= 0 ? options().indexOf(tag.options[found]!.schema) : fitting(props.value, options())
    }
    return fitting(props.value, options())
  })
  const label = () => props.label ?? props.schema.title ?? humanise(props.name)
  const choices = () =>
    tagged()
      ? tagged()!.options.map((option) => ({ value: String(options().indexOf(option.schema)), label: optionLabel(option.value, option.schema.properties?.[tagged()!.key]?.["x-cfg-labels"]) }))
      : options().map((option, at) => ({ value: String(at), label: formLabel(t, option, at) }))
  const choose = (next: string) => {
    const chosen = options()[Number(next)]
    if (!chosen || Number(next) === index()) return
    props.onChange(initial(chosen))
  }
  const hide = () => (tagged() ? new Set([tagged()!.key]) : undefined)
  const select = () => <Select ui={ui} label={`${label()}: ${t("field.variant")}`} value={index() >= 0 ? String(index()) : undefined} placeholder={t("field.unset")} options={choices()} onChange={choose} />
  const control = (
    <div class="cfg-union">
      {/* Inside an entry the choice has no row of its own: give it one, named by the setting that tells the forms apart. */}
      <Show when={props.bare && tagged()} fallback={select()}>
        <div class="cfg-row">
          <div class="cfg-row-text">
            <span class="cfg-label">{humanise(tagged()!.key)}</span>
          </div>
          <div class="cfg-row-control">{select()}</div>
        </div>
      </Show>
      <Show when={index() >= 0 ? options()[index()] : undefined} keyed>
        {(chosen) => <Field env={props.env} schema={chosen} path={props.path} name={props.name} label={label()} value={props.value} inList={props.inList} bare entry={props.entry} hide={hide()} onChange={(next) => props.onChange(next ?? initial(chosen))} />}
      </Show>
    </div>
  )
  return (
    <Show when={!props.bare} fallback={control}>
      <Shell {...props} wide control={control} />
    </Show>
  )
}

/** Any value as JSON text, applied once it parses. */
export function JsonField(props: { ctx: Context; label: string; value: Json | undefined; set: (value: Json | undefined) => void; rows?: number }) {
  const t = props.ctx.t as T
  const text = (value: Json | undefined) => (value === undefined ? "" : JSON.stringify(value, null, 2))
  const [draft, setDraft] = createSignal(text(props.value))
  const [error, setError] = createSignal("")
  let focused = false
  // Follow changes made elsewhere, but never replace what is being typed.
  createEffect(() => {
    const next = text(props.value)
    if (!focused) (setDraft(next), setError(""))
  })
  const apply = (raw: string) => {
    if (raw.trim() === "") return (setError(""), props.set(undefined))
    try {
      const parsed = JSON.parse(raw) as Json
      setError("")
      if (!same(parsed, props.value)) props.set(parsed)
    } catch (cause) {
      setError(t("field.jsonInvalid", { error: cause instanceof Error ? cause.message : String(cause) }))
    }
  }
  return (
    <div class="cfg-json">
      <textarea
        class="cfg-input cfg-textarea cfg-mono"
        spellcheck={false}
        rows={props.rows ?? Math.min(14, Math.max(3, draft().split("\n").length + 1))}
        aria-label={`${props.label}: ${t("field.json")}`}
        aria-invalid={Boolean(error())}
        value={draft()}
        onFocus={() => (focused = true)}
        onInput={(event) => {
          setDraft(event.currentTarget.value)
          apply(event.currentTarget.value)
        }}
        onBlur={() => {
          focused = false
          if (!error()) setDraft(text(props.value))
        }}
      />
      <Show when={error()}>
        <span class="cfg-issue" role="alert">{error()}</span>
      </Show>
    </div>
  )
}

function scalarInput(kind: string, raw: string): Json {
  if (kind === "mixed") return parseMixed(raw) ?? ""
  return (kind === "number" || kind === "integer") && raw.trim() !== "" && Number.isFinite(Number(raw)) ? Number(raw) : raw
}

/** A list of strings or numbers: one input per item, with add, remove and reorder. */
function ListEditor(props: { ctx: Context; id: string; label: string; example?: string; schema: JsonSchema; value: readonly Json[]; invalid: boolean; set: (value: Json[]) => void }) {
  const ui = props.ctx.ui
  const t = props.ctx.t as T
  const kind = () => fieldKind(props.schema)
  const update = (index: number, next: Json | undefined) => {
    const copy = [...props.value]
    if (next === undefined) copy.splice(index, 1)
    else copy[index] = next
    props.set(copy)
  }
  const first = (props.schema.enum?.[0] ?? (kind() === "number" || kind() === "integer" ? 0 : "")) as Json
  return (
    <div class="cfg-list" id={props.id} role="group" aria-label={props.label}>
      <Index each={props.value}>
        {(item, index) => (
          <div>
            <Show
              when={kind() === "enum"}
              fallback={
                <input class="cfg-input" value={String(item())} placeholder={props.example ? t("field.placeholder", { value: props.example }) : undefined} aria-label={t("field.item", { name: props.label, index: index + 1 })} aria-invalid={props.invalid} onChange={(event) => update(index, scalarInput(kind(), event.currentTarget.value))} />
              }
            >
              <Select
                ui={ui}
                label={t("field.item", { name: props.label, index: index + 1 })}
                value={JSON.stringify(item())}
                options={(props.schema.enum ?? []).map((option) => ({ value: JSON.stringify(option), label: optionLabel(option, props.schema["x-cfg-labels"]) }))}
                onChange={(next) => update(index, JSON.parse(next) as Json)}
              />
            </Show>
            <ui.IconButton icon="close-small" size="small" variant="ghost" label={t("field.removeItem", { name: props.label, index: index + 1 })} onClick={() => update(index, undefined)} />
          </div>
        )}
      </Index>
      <div>
        <ui.Button size="small" variant="ghost" icon="plus-small" onClick={() => props.set([...props.value, first])}>
          {t("field.addItem")}
        </ui.Button>
      </div>
    </div>
  )
}

/** Names mapped to simple values (headers, environment variables): one row per name. */
function MapEditor(props: { ctx: Context; id: string; label: string; example?: string; keyExample?: string; schema: JsonSchema; value: JsonObject; invalid: boolean; set: (value: JsonObject) => void }) {
  const ui = props.ctx.ui
  const t = props.ctx.t as T
  const kind = () => fieldKind(props.schema)
  const [name, setName] = createSignal("")
  const rename = (from: string, to: string) => {
    const key = to.trim()
    if (!key || key === from || key in props.value) return
    props.set(Object.fromEntries(Object.entries(props.value).map(([k, v]) => [k === from ? key : k, v])))
  }
  const update = (key: string, next: Json | undefined) => props.set(withKey(props.value, key, next))
  const add = () => {
    const key = name().trim()
    if (!key || key in props.value) return
    update(key, (props.schema.default ?? props.schema.enum?.[0] ?? (kind() === "number" || kind() === "integer" ? 0 : "")) as Json)
    setName("")
  }
  return (
    <div class="cfg-list cfg-map" id={props.id} role="group" aria-label={props.label}>
      <Index each={Object.entries(props.value)}>
        {(entry) => {
          const key = () => entry()[0]
          const item = () => entry()[1]
          return (
          <div>
            <input class="cfg-input cfg-mono" value={key()} aria-label={t("field.mapKey", { name: props.label })} onChange={(event) => rename(key(), event.currentTarget.value)} />
            <input
              class="cfg-input"
              type={item() === MASK ? "text" : isSecret(key(), props.schema) ? "password" : "text"}
              value={String(item())}
              placeholder={props.example ? t("field.placeholder", { value: props.example }) : undefined}
              aria-label={t("field.mapValue", { name: props.label, key: key() })}
              aria-invalid={props.invalid}
              onChange={(event) => update(key(), scalarInput(kind(), event.currentTarget.value))}
            />
            <ui.IconButton icon="close-small" size="small" variant="ghost" label={t("field.removeEntry", { key: key() })} onClick={() => update(key(), undefined)} />
          </div>
          )
        }}
      </Index>
      <div>
        <input class="cfg-input cfg-mono" value={name()} placeholder={props.keyExample ? t("field.mapNew.example", { value: props.keyExample }) : t("field.mapNew")} aria-label={t("field.mapKey", { name: props.label })} onInput={(event) => setName(event.currentTarget.value)} onKeyDown={(event) => event.key === "Enter" && add()} />
        <ui.Button size="small" variant="ghost" icon="plus-small" disabled={!name().trim() || name().trim() in props.value} onClick={add}>
          {t("field.add")}
        </ui.Button>
      </div>
    </div>
  )
}

/** The settings of one section: each top-level key the schema declares, in the order given. */
export function SectionFields(props: { env: FormEnv; root: JsonSchema; keys: readonly string[]; value: JsonObject; set: (key: string, value: Json | undefined) => void }) {
  const t = props.env.ctx.t as T
  const keys = () => props.keys.filter((key) => props.root.properties?.[key])
  // A section of one object setting (such as `mcp`) shows its settings as the section's rows: the section heading
  // already names it, so a second heading and a level of indentation would add nothing.
  const only = () => (keys().length === 1 && Object.keys(props.root.properties![keys()[0]!]!.properties ?? {}).length > 0 ? keys()[0] : undefined)
  return (
    <Show when={keys().length > 0} fallback={<p class="cfg-empty">{t("section.empty")}</p>}>
      <div class="cfg-card">
        <Show
          when={only()}
          fallback={
            <For each={keys()}>
              {(key) => <Field env={props.env} schema={props.root.properties![key]!} path={[key]} name={key} value={props.value[key]} onChange={(next) => props.set(key, next)} />}
            </For>
          }
        >
          {(key) => <Field env={props.env} schema={props.root.properties![key()]!} path={[key()]} name={key()} value={props.value[key()]} bare onChange={(next) => props.set(key(), next && typeof next === "object" && !Array.isArray(next) && !Object.keys(next).length ? undefined : next)} />}
        </Show>
      </div>
    </Show>
  )
}

/** A titled section of a page, as the native settings pages head their lists. */
export function Sec(props: { title?: string; description?: string; actions?: JSX.Element; children: JSX.Element }) {
  return (
    <section class="cfg-sec" aria-label={props.title}>
      <Show when={props.title || props.actions}>
        <div class="cfg-sec-head">
          <Show when={props.title}>
            <h3 class="cfg-sec-title">{props.title}</h3>
          </Show>
          <span class="cfg-spacer" />
          {props.actions}
        </div>
      </Show>
      <Show when={props.description}>
        <p class="cfg-help">{props.description}</p>
      </Show>
      {props.children}
    </section>
  )
}

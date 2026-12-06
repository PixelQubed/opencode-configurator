/**
 * How OpenCode 2.4.5 combines configuration documents, and where each value comes from.
 *
 * The server keeps every document it read, in order (lowest precedence first: managed policies, integrations,
 * global `opencode.json`, global `opencode.jsonc`, `$OPENCODE_CONFIG`, project files from the outermost folder in,
 * project `.opencode` folders, `$OPENCODE_CONFIG_CONTENT`, managed system files). It never builds one merged document:
 * each part of the server reads the list and combines its own section. The rules below are the ones those parts
 * apply, read from the 2.4.5 server bundle (see docs/precedence.md). A setting without a verified rule is treated as
 * "the last document that sets it wins", and says so (`verified: false`).
 */
import type { Json, JsonObject } from "../shared/core/options"

export type Rule =
  /** The last document that sets the value wins, whole: a later object replaces an earlier one entirely. */
  | { readonly kind: "last"; readonly verified: boolean }
  /** An object whose fields are combined one by one (each field by its own rule). */
  | { readonly kind: "fields"; readonly verified: boolean; readonly fields?: Readonly<Record<string, Rule>>; readonly other?: Rule }
  /** A map of named entries (agents, MCP servers); each entry is combined by `item`. */
  | { readonly kind: "entries"; readonly verified: boolean; readonly item: Rule }
  /** Lists are joined in document order: later items come after earlier ones. */
  | { readonly kind: "append"; readonly verified: boolean }
  /** Lists are joined in document order, each distinct item once. */
  | { readonly kind: "union"; readonly verified: boolean }

const last = (verified = true): Rule => ({ kind: "last", verified })
const append: Rule = { kind: "append", verified: true }
const union: Rule = { kind: "union", verified: true }

/** Agents: each field of each agent by the last document that sets it; permissions add to the agent's list. */
const agent: Rule = {
  kind: "fields",
  verified: true,
  fields: {
    permissions: append,
    request: { kind: "fields", verified: true, fields: { headers: { kind: "entries", verified: true, item: last() }, body: { kind: "entries", verified: true, item: last() } } },
  },
  other: last(),
}

const fields = (other: Rule = last(), more?: Record<string, Rule>): Rule => ({ kind: "fields", verified: true, other, ...(more ? { fields: more } : {}) })
const byName = (item: Rule = last()): Rule => ({ kind: "entries", verified: true, item })

/** Provider and model settings: each document updates the provider (or model) it names, field by field. */
const providerParts = { compatibility: fields(), settings: fields(), headers: byName(), body: fields() }
const provider: Rule = fields(last(), {
  ...providerParts,
  models: byName(fields(last(), { ...providerParts, capabilities: fields(), limit: fields() })),
})

/**
 * The top-level settings with a rule read from the 2.4.5 code (docs/precedence.md); anything else is `last`
 * unverified. `share`, `username`, `enterprise`, `update` and `lsp` are not combined by the server's configuration
 * code (clients read them), so they stay unverified.
 */
export const RULES: Readonly<Record<string, Rule>> = {
  permissions: append,
  plugins: append,
  /** Joined, later documents' policies first; when policies conflict the earliest document's wins. */
  policies: append,
  instructions: union,
  skills: union,
  model: last(),
  default_agent: last(),
  websearch: last(),
  shell: last(),
  snapshots: last(),
  /** Read whole from the last document that sets it: a later `tool_output` drops an earlier one's other limit. */
  tool_output: last(),
  warming: last(),
  automations: last(),
  timezone: last(),
  worktree: fields(),
  /** The last document with an `experimental` object decides every flag; earlier objects are ignored whole. */
  experimental: last(),
  compaction: fields(),
  media: fields(last(), { image: fields() }),
  watcher: fields(last(), { ignore: append }),
  /** Per formatter, field by field, `environment` by key; `true` or `false` in a later document resets them all. */
  formatter: byName(fields(last(), { environment: byName() })),
  references: byName(),
  providers: byName(provider),
  agents: byName(agent),
  commands: byName(),
  mcp: { kind: "fields", verified: true, fields: { timeout: fields(), servers: byName() }, other: last(false) },
}

export const ROOT_RULE: Rule = { kind: "fields", verified: true, fields: RULES, other: last(false) }

/** The rule for the value at `path`. */
export function ruleAt(path: readonly string[], root: Rule = ROOT_RULE): Rule {
  let rule = root
  for (const key of path) {
    if (rule.kind === "fields") rule = rule.fields?.[key] ?? rule.other ?? last(false)
    else if (rule.kind === "entries") rule = rule.item
    else return rule
  }
  return rule
}

/**
 * The part of `path` that the server combines as one unit: the path itself inside objects combined field by field,
 * or the nearest enclosing setting that is replaced whole or joined as a list. Setting `experimental.todo` in a file
 * is overridden by any later file that sets `experimental` at all, because `experimental` is one unit.
 */
export function unitOf(path: readonly string[], root: Rule = ROOT_RULE): { path: readonly string[]; rule: Rule } {
  let rule = root
  for (let index = 0; index < path.length; index++) {
    if (rule.kind === "last" || rule.kind === "append" || rule.kind === "union") return { path: path.slice(0, index), rule }
    rule = rule.kind === "fields" ? rule.fields?.[path[index]!] ?? rule.other ?? last(false) : rule.item
  }
  return { path, rule }
}

const isObject = (value: unknown): value is JsonObject => Boolean(value) && typeof value === "object" && !Array.isArray(value)

export function valueAt(value: Json | undefined, path: readonly string[]): Json | undefined {
  let current = value
  for (const key of path) {
    if (!isObject(current)) return undefined
    current = current[key]
  }
  return current
}

/** Combines the values of several documents (lowest precedence first) by a rule. */
export function combine(values: readonly (Json | undefined)[], rule: Rule = ROOT_RULE): Json | undefined {
  const present = values.filter((value) => value !== undefined)
  if (present.length === 0) return undefined
  switch (rule.kind) {
    case "last":
      return present[present.length - 1]
    case "append":
      return present.flatMap((value) => (Array.isArray(value) ? value : []))
    case "union": {
      const seen = new Set<string>()
      const out: Json[] = []
      for (const value of present) for (const item of Array.isArray(value) ? value : []) if (!seen.has(JSON.stringify(item))) (seen.add(JSON.stringify(item)), out.push(item))
      return out
    }
    case "fields":
    case "entries": {
      // A value that is not an object (`formatter: false`) replaces everything before it; objects after it start again.
      let reset = -1
      present.forEach((value, index) => (isObject(value) ? undefined : (reset = index)))
      if (reset === present.length - 1) return present[reset]
      const objects = present.slice(reset + 1).filter(isObject)
      const out: JsonObject = {}
      for (const key of new Set(objects.flatMap((value) => Object.keys(value)))) {
        const child = rule.kind === "fields" ? rule.fields?.[key] ?? rule.other ?? last(false) : rule.item
        const combined = combine(objects.map((value) => value[key]), child)
        if (combined !== undefined) out[key] = combined
      }
      return out
    }
  }
}

/**
 * Where the value at `path` comes from, seen from one document (`at`, an index into `values`):
 * - `default`: no document sets it; the server's own default applies.
 * - `configured`: this document sets it and no later document replaces it, so it is in effect.
 * - `overridden`: this document sets it, but a later document replaces it (listed in `by`).
 * - `inherited`: this document does not set it; an earlier one does (`from`), and its value is in effect unless a
 *   later one replaces it (then `by` is set as well).
 * - `adds`: a list setting this document adds to; `from` and `by` name the other documents that add items.
 * - `elsewhere`: this document does not set it, and only later documents do (`by`).
 */
export type State = "default" | "configured" | "overridden" | "inherited" | "adds" | "elsewhere"

export interface Provenance {
  readonly state: State
  /** Earlier documents (indexes) that set the unit. */
  readonly from: readonly number[]
  /** Later documents (indexes) that set the unit. */
  readonly by: readonly number[]
  /** The setting's unit, when the path is inside one (see `unitOf`). */
  readonly unit: readonly string[]
  readonly rule: Rule
  /** The value in effect, combined over every document. */
  readonly effective: Json | undefined
}

export function provenance(values: readonly (Json | undefined)[], at: number, path: readonly string[], root: Rule = ROOT_RULE): Provenance {
  const unit = unitOf(path, root)
  const setsUnit = values.map((value) => valueAt(value, unit.path) !== undefined)
  // A unit replaced whole that this document sets itself hides whatever earlier documents put in it.
  const hides = unit.rule.kind === "last" && unit.path.length < path.length && setsUnit[at] === true
  const from = hides ? [] : setsUnit.flatMap((set, index) => (set && index < at ? [index] : []))
  const by = setsUnit.flatMap((set, index) => (set && index > at ? [index] : []))
  const own = valueAt(values[at], path) !== undefined
  const effective = valueAt(combine(values, root), path)
  const list = unit.rule.kind === "append" || unit.rule.kind === "union"
  // An object combined field by field (a group such as `compaction`) is never replaced as a whole.
  const merged = unit.rule.kind === "fields" || unit.rule.kind === "entries"
  let state: State
  if (own) state = list ? "adds" : by.length > 0 && !merged ? "overridden" : "configured"
  else if (from.length > 0) state = list ? "adds" : "inherited"
  else if (by.length > 0) state = "elsewhere"
  else state = "default"
  return { state, from, by, unit: unit.path, rule: unit.rule, effective }
}

/** What one document contributes to a setting. */
export interface Contribution {
  /** The document's index, in reading order. */
  readonly index: number
  /** The value at the setting's path in that document (undefined when it has none, or when a whole-replaced unit around it has no such field). */
  readonly value: Json | undefined
  /**
   * `wins`: this document's value is the one in effect. `replaced`: it sets the setting but a later document replaces it.
   * `adds`: it adds to a list, or to an object combined field by field. `unset`: it does not set it.
   */
  readonly role: "wins" | "replaced" | "adds" | "unset"
}

/** The documents in precedence order (lowest first) with what each contributes to the setting at `path`. */
export function trace(values: readonly (Json | undefined)[], path: readonly string[], root: Rule = ROOT_RULE): Contribution[] {
  const unit = unitOf(path, root)
  const together = unit.rule.kind !== "last"
  const sets = values.map((value) => valueAt(value, together ? path : unit.path) !== undefined)
  const winner = sets.lastIndexOf(true)
  return values.map((value, index) => ({
    index,
    value: valueAt(value, path),
    role: !sets[index] ? "unset" : together ? "adds" : index === winner ? "wins" : "replaced",
  }))
}

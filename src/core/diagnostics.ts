/**
 * Read-only findings about the configuration of one location. Nothing here changes a file.
 *
 * The most reliable check compares each file with what the server made of it: OpenCode 2.4.5 drops a malformed or
 * unknown setting without failing the file (it only logs "configuration normalization diagnostic"), so a setting
 * present in the file but missing from the server's decoded copy is a setting the server ignores.
 */
import { type Issue, type Json, type JsonObject, type JsonSchema, validate } from "../shared/core/options"
import type { AgentView, Diagnostic, LayerKind, ShellView } from "../types"
import { combine, valueAt } from "./merge"
import { type AvailableModel, availability, parseModel } from "./models"
import { rulesOf, shadowed } from "./permissions"

export interface DiagnosticLayer {
  readonly id: string
  readonly kind: LayerKind
  readonly path: string
  readonly read: boolean
  readonly exists: boolean
  readonly parseError: string
  readonly file?: JsonObject
  readonly server?: JsonObject
}

export interface DiagnosticInput {
  readonly layers: readonly DiagnosticLayer[]
  readonly schema?: JsonSchema
  /** Empty when the server could not be asked; model checks are then skipped. */
  readonly models: readonly AvailableModel[]
  readonly agents: readonly AgentView[]
  readonly shells: readonly ShellView[]
  readonly serverOk: boolean
}

const isObject = (value: unknown): value is JsonObject => Boolean(value) && typeof value === "object" && !Array.isArray(value)
const pointer = (path: readonly (string | number)[]) => (path.length ? "/" + path.map((part) => String(part).replace(/~/g, "~0").replace(/\//g, "~1")).join("/") : "/")

/** Settings present in `file` that the server's decoded copy does not have. */
export function ignoredSettings(file: Json | undefined, server: Json | undefined, path: (string | number)[] = []): { path: (string | number)[]; items?: number }[] {
  if (isObject(file)) {
    if (!isObject(server)) return path.length ? [{ path }] : []
    return Object.keys(file).flatMap((key) => (key.startsWith("$") ? [] : key in server ? ignoredSettings(file[key], server[key], [...path, key]) : [{ path: [...path, key] }]))
  }
  if (Array.isArray(file)) {
    if (!Array.isArray(server)) return [{ path }]
    return file.length > server.length ? [{ path, items: file.length - server.length }] : []
  }
  return []
}

/** The model references a document makes, with where. */
export function modelReferences(value: JsonObject | undefined): { path: string[]; value: Json }[] {
  if (!value) return []
  const out: { path: string[]; value: Json }[] = []
  if (value.model !== undefined) out.push({ path: ["model"], value: value.model })
  for (const group of ["agents", "commands"] as const) {
    const map = value[group]
    if (!isObject(map)) continue
    for (const [name, item] of Object.entries(map)) if (isObject(item) && item.model !== undefined) out.push({ path: [group, name, "model"], value: item.model })
  }
  return out
}

const SECRET_VALUE = /(api[-_]?key|token|secret|password|authorization)/i

export function diagnose(input: DiagnosticInput): Diagnostic[] {
  const out: Diagnostic[] = []
  const read = input.layers.filter((layer) => layer.read)

  for (const layer of input.layers) {
    if (layer.exists && layer.parseError) {
      out.push({ severity: "error", code: "parse", layer: layer.id, params: { error: layer.parseError } })
      continue
    }
    if (layer.exists && !layer.read && layer.file) out.push({ severity: "warning", code: "not-read", layer: layer.id })
    if (!layer.file) continue
    const issues: readonly Issue[] = input.schema ? validate(layer.file, input.schema).issues : []
    const reported = new Set<string>()
    if (layer.read) {
      for (const item of ignoredSettings(layer.file, layer.server)) {
        const at = pointer(item.path)
        const reason = issues.find((issue) => issue.path === at || issue.path.startsWith(`${at}/`))
        reported.add(at)
        out.push({
          severity: "warning",
          code: item.items ? "ignored-items" : reason?.undeclared ? "ignored-unknown" : "ignored",
          layer: layer.id,
          path: at,
          params: { reason: reason && !reason.undeclared ? reason.message : "", count: item.items ?? 0 },
        })
      }
    }
    for (const issue of issues) {
      if ([...reported].some((at) => issue.path === at || issue.path.startsWith(`${at}/`))) continue
      out.push({ severity: issue.undeclared ? "warning" : "error", code: issue.undeclared ? "unknown-setting" : "invalid", layer: layer.id, path: issue.path, params: { reason: issue.message } })
    }
    if ((layer.kind === "project" || layer.kind === "project-dir") && hasPlainSecret(layer.file)) out.push({ severity: "info", code: "secret-in-project", layer: layer.id })
  }

  // Both files in one folder: the server reads opencode.json, then opencode.jsonc, so the .jsonc file wins.
  const byFolder = new Map<string, DiagnosticLayer[]>()
  for (const layer of input.layers.filter((item) => item.exists && item.path)) {
    const folder = layer.path.replace(/[\\/][^\\/]+$/, "")
    byFolder.set(folder, [...(byFolder.get(folder) ?? []), layer])
  }
  for (const [folder, list] of byFolder) if (list.length > 1) out.push({ severity: "info", code: "both-files", params: { folder } })

  // `experimental` is replaced whole by the last document that has it.
  const experimental = read.filter((layer) => layer.server?.experimental !== undefined)
  for (const layer of experimental.slice(0, -1)) out.push({ severity: "warning", code: "experimental-replaced", layer: layer.id, path: "/experimental", params: { by: experimental[experimental.length - 1]!.id } })

  // Permission rules that can never decide, across the whole top-level list in reading order.
  const sources = read.flatMap((layer) => rulesOf(layer.server?.permissions).map((rule, index) => ({ rule, layer: layer.id, index })))
  for (const finding of shadowed(sources.map((item) => item.rule))) {
    const at = sources[finding.index]!
    const by = sources[finding.by]!
    out.push({ severity: finding.kind === "overridden" ? "warning" : "info", code: `permission-${finding.kind}`, layer: at.layer, path: `/permissions/${at.index}`, params: { by: by.layer, index: by.index + 1, rule: `${at.rule.action} ${at.rule.resource}` } })
  }
  for (const [agent, list] of agentRuleLists(read)) {
    for (const finding of shadowed(list.map((item) => item.rule))) {
      const at = list[finding.index]!
      const by = list[finding.by]!
      out.push({ severity: finding.kind === "overridden" ? "warning" : "info", code: `permission-${finding.kind}`, layer: at.layer, path: `/agents/${agent}/permissions/${at.index}`, params: { by: by.layer, index: by.index + 1, rule: `${at.rule.action} ${at.rule.resource}` } })
    }
  }

  if (input.serverOk && input.models.length > 0) {
    for (const layer of read) {
      for (const reference of modelReferences(layer.server)) {
        const ref = parseModel(reference.value)
        if (!ref) continue
        const state = availability(ref, input.models)
        if (state !== "available") out.push({ severity: "warning", code: `model-${state}`, layer: layer.id, path: pointer(reference.path), params: { model: `${ref.providerID}/${ref.model}${ref.variant ? `#${ref.variant}` : ""}` } })
      }
    }
  }

  const effective = combine(read.map((layer) => layer.server))
  const defaultAgent = valueAt(effective, ["default_agent"])
  if (input.serverOk && typeof defaultAgent === "string" && input.agents.length > 0) {
    const agent = input.agents.find((item) => item.id === defaultAgent)
    if (!agent) out.push({ severity: "warning", code: "default-agent-missing", path: "/default_agent", params: { agent: defaultAgent } })
    else if (agent.mode === "subagent" || agent.hidden) out.push({ severity: "warning", code: "default-agent-unusable", path: "/default_agent", params: { agent: defaultAgent } })
  }
  const shell = valueAt(effective, ["shell"])
  if (typeof shell === "string" && input.shells.length > 0 && !input.shells.some((item) => item.name === shell || item.path.toLowerCase() === shell.toLowerCase())) {
    out.push({ severity: "info", code: "shell-unknown", path: "/shell", params: { shell } })
  }
  return out
}

/** Each agent's configured rules across documents, in reading order. */
function agentRuleLists(layers: readonly DiagnosticLayer[]) {
  const lists = new Map<string, { rule: ReturnType<typeof rulesOf>[number]; layer: string; index: number }[]>()
  for (const layer of layers) {
    const agents = layer.server?.agents
    if (!isObject(agents)) continue
    for (const [name, agent] of Object.entries(agents)) {
      if (!isObject(agent)) continue
      const rules = rulesOf(agent.permissions).map((rule, index) => ({ rule, layer: layer.id, index }))
      if (rules.length) lists.set(name, [...(lists.get(name) ?? []), ...rules])
    }
  }
  return lists
}

/** A credential written into a project file, which is often committed; an `{env:NAME}` reference is fine. */
function hasPlainSecret(value: Json | undefined, key = ""): boolean {
  if (typeof value === "string") return SECRET_VALUE.test(key) && value !== "" && !/^\{env:[^}]+\}$/.test(value)
  if (Array.isArray(value)) return value.some((item) => hasPlainSecret(item, key))
  if (isObject(value)) return Object.entries(value).some(([name, item]) => hasPlainSecret(item, name))
  return false
}

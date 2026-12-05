/**
 * Model references in configuration. The 2.4.5 schema accepts two spellings, and the editor keeps whichever one a
 * file already uses:
 * - a string `provider/model` or `provider/model#variant` (`Config.ModelShort`);
 * - an object `{ "providerID": …, "model": …, "variant"?: … }`.
 * Availability is judged against the models the server lists for the location (`GET /api/model`), which already
 * reflects the providers that are configured and connected.
 */
import type { Json } from "../shared/core/options"

export interface ModelRef {
  readonly providerID: string
  readonly model: string
  readonly variant?: string
  /** How the value was written, so a change keeps that spelling. */
  readonly form: "string" | "object"
}

/**
 * What the server says about a model, for the catalogue. Only descriptive fields are kept: the server's `settings`,
 * `headers` and `body` can hold credentials and are never read.
 */
export interface ModelInfo {
  readonly family?: string
  readonly type?: string
  readonly status?: string
  readonly enabled: boolean
  /** Release date, milliseconds since 1970. */
  readonly released?: number
  readonly limit: { readonly context?: number; readonly input?: number; readonly output?: number }
  /** US dollars per million tokens, from the first price the server lists. */
  readonly cost?: { readonly input?: number; readonly output?: number; readonly cacheRead?: number; readonly cacheWrite?: number }
  /** Capability flags that are on (`tools`, `reasoning`, `temperature`, …). */
  readonly capabilities: readonly string[]
  readonly input: readonly string[]
  readonly output: readonly string[]
}

/** A model as `GET /api/model` reports it, reduced to what the picker and the catalogue need. */
export interface AvailableModel {
  readonly providerID: string
  readonly modelID: string
  readonly name: string
  readonly variants: readonly string[]
  readonly info?: ModelInfo
}

const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : undefined)
const strings = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [])

function modelInfo(item: Record<string, unknown>): ModelInfo {
  const limit = (item.limit ?? {}) as Record<string, unknown>
  const price = (Array.isArray(item.cost) ? item.cost[0] : item.cost) as Record<string, unknown> | undefined
  const cache = (price?.cache ?? {}) as Record<string, unknown>
  const capabilities = (item.capabilities ?? {}) as Record<string, unknown>
  const released = num((item.time as Record<string, unknown> | undefined)?.released)
  const cost = price ? { input: num(price.input), output: num(price.output), cacheRead: num(cache.read), cacheWrite: num(cache.write) } : undefined
  return {
    ...(typeof item.family === "string" ? { family: item.family } : {}),
    ...(typeof item.type === "string" ? { type: item.type } : {}),
    ...(typeof item.status === "string" ? { status: item.status } : {}),
    enabled: item.enabled !== false,
    ...(released !== undefined ? { released } : {}),
    limit: { context: num(limit.context), input: num(limit.input), output: num(limit.output) },
    ...(cost ? { cost } : {}),
    capabilities: Object.entries(capabilities).flatMap(([key, value]) => (value === true ? [key] : [])),
    input: strings(capabilities.input),
    output: strings(capabilities.output),
  }
}

export function parseModel(value: Json | undefined): ModelRef | undefined {
  if (typeof value === "string") {
    const match = /^([^/#]+)\/([^#]+)(?:#([^#]+))?$/.exec(value)
    if (!match) return undefined
    return { providerID: match[1]!, model: match[2]!, ...(match[3] ? { variant: match[3] } : {}), form: "string" }
  }
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const record = value as Record<string, Json>
    if (typeof record.providerID !== "string" || typeof record.model !== "string") return undefined
    return { providerID: record.providerID, model: record.model, ...(typeof record.variant === "string" && record.variant ? { variant: record.variant } : {}), form: "object" }
  }
  return undefined
}

export function formatModel(ref: ModelRef): Json {
  if (ref.form === "object") return { providerID: ref.providerID, model: ref.model, ...(ref.variant ? { variant: ref.variant } : {}) }
  return `${ref.providerID}/${ref.model}${ref.variant ? `#${ref.variant}` : ""}`
}

export const modelLabel = (ref: ModelRef) => `${ref.providerID}/${ref.model}${ref.variant ? ` · ${ref.variant}` : ""}`

/** Reduces the server's model list to the picker's needs; unreadable rows are skipped. */
export function availableModels(data: unknown): AvailableModel[] {
  if (!Array.isArray(data)) return []
  const out: AvailableModel[] = []
  for (const item of data as Record<string, unknown>[]) {
    if (!item || typeof item.providerID !== "string" || typeof (item.modelID ?? item.id) !== "string") continue
    const variants = Array.isArray(item.variants) ? (item.variants as { id?: unknown }[]).flatMap((variant) => (typeof variant?.id === "string" ? [variant.id] : [])) : []
    out.push({ providerID: item.providerID, modelID: String(item.modelID ?? item.id), name: typeof item.name === "string" ? item.name : String(item.modelID ?? item.id), variants, info: modelInfo(item) })
  }
  return out
}

export type Availability = "available" | "unknown-model" | "unknown-provider" | "unknown-variant"

export function availability(ref: ModelRef, models: readonly AvailableModel[]): Availability {
  if (!models.some((model) => model.providerID === ref.providerID)) return "unknown-provider"
  const model = models.find((candidate) => candidate.providerID === ref.providerID && candidate.modelID === ref.model)
  if (!model) return "unknown-model"
  if (ref.variant && !model.variants.includes(ref.variant)) return "unknown-variant"
  return "available"
}

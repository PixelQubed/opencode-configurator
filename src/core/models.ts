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

/** A model as `GET /api/model` reports it, reduced to what the picker needs. */
export interface AvailableModel {
  readonly providerID: string
  readonly modelID: string
  readonly name: string
  readonly variants: readonly string[]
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
    out.push({ providerID: item.providerID, modelID: String(item.modelID ?? item.id), name: typeof item.name === "string" ? item.name : String(item.modelID ?? item.id), variants })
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

/**
 * Masking for whole configuration documents. The shared `mask` hides credential-like keys and write-only
 * properties; this adds maps whose values the schema declares write-only (such as `service.json`'s `env`), whose
 * keys are arbitrary names.
 */
import { type Json, type JsonObject, type JsonSchema, MASK, mask } from "../shared/core/options"

const isObject = (value: unknown): value is JsonObject => Boolean(value) && typeof value === "object" && !Array.isArray(value)
const join = (path: string, key: string) => `${path === "/" ? "" : path}/${key.replace(/~/g, "~0").replace(/\//g, "~1")}`

export function maskDocument(value: JsonObject, schema?: JsonSchema): { masked: JsonObject; secrets: Map<string, string> } {
  const { masked, secrets } = mask(value, schema)
  const out = masked as JsonObject
  writeOnlyMaps(value, out, schema, "/", secrets)
  return { masked: out, secrets }
}

function writeOnlyMaps(value: Json, target: Json, schema: JsonSchema | undefined, path: string, secrets: Map<string, string>): void {
  if (!schema || !isObject(value) || !isObject(target)) return
  // `mask` returns fresh objects, so filling in this copy changes nothing the caller passed in.
  const out = target as JsonObject
  const extra = isObject(schema.additionalProperties) ? (schema.additionalProperties as JsonSchema) : undefined
  for (const [key, item] of Object.entries(value)) {
    const at = join(path, key)
    const property = schema.properties?.[key]
    if (!property && extra?.writeOnly && typeof item === "string" && item !== "") {
      secrets.set(at, item)
      out[key] = MASK
      continue
    }
    writeOnlyMaps(item, out[key]!, property ?? extra, at, secrets)
  }
}

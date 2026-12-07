/**
 * The configuration schema of the OpenCode server that is actually running.
 *
 * OpenCode 2.4.5 publishes no standalone configuration schema file, but its server's OpenAPI document
 * (`GET /openapi.json`) carries the exact schema it decodes configuration documents with: `Config.InfoEncoded`,
 * with the shapes it refers to under `components.schemas`. Reading it from the server the app uses means the form
 * always matches that server's version, including settings a newer or older release adds or removes.
 *
 * The schema is dereferenced into one tree (it has no reference cycles in 2.4.5; a cycle would be cut and reported),
 * and `allOf` lists of plain objects are merged, so the validator and the form see ordinary JSON Schema.
 */
import type { JsonSchema } from "../shared/core/options"
import { annotate } from "./descriptions"

export const ROOT_SCHEMA = "Config.InfoEncoded"

export interface ConfigSchema {
  /** The dereferenced schema of one configuration document. */
  readonly root: JsonSchema
  /** The server version the schema came from (`GET /api/info`; the OpenAPI `info.version` is the API's, 0.0.1). */
  readonly version: string
  /** References that could not be resolved or formed a cycle; their nodes accept any value. */
  readonly unresolved: readonly string[]
}

interface OpenApi {
  readonly components?: { readonly schemas?: Readonly<Record<string, JsonSchema>> }
}

const isObject = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === "object" && !Array.isArray(value)

/** Reads the configuration schema out of an OpenAPI document; throws when the document does not carry one. */
export function configSchema(document: unknown, version: string): ConfigSchema {
  const api = document as OpenApi
  const schemas = api?.components?.schemas
  if (!schemas || !isObject(schemas[ROOT_SCHEMA])) throw new Error(`the server's OpenAPI document has no ${ROOT_SCHEMA} schema`)
  const unresolved = new Set<string>()
  // Names, descriptions, examples and documentation links the OpenAPI document leaves out (see descriptions.ts).
  const root = annotate(deref(schemas[ROOT_SCHEMA]!, schemas, [], unresolved))
  return { root, version, unresolved: [...unresolved].sort() }
}

function deref(node: JsonSchema, schemas: Readonly<Record<string, JsonSchema>>, stack: readonly string[], unresolved: Set<string>): JsonSchema {
  if (typeof node.$ref === "string") {
    const name = node.$ref.replace(/^#\/components\/schemas\//, "")
    const target = schemas[name]
    if (!target || stack.includes(name)) {
      unresolved.add(name)
      return { description: `The shape ${name} could not be read from the server's schema.` }
    }
    const { $ref: _ref, ...rest } = node
    return { ...deref(target, schemas, [...stack, name], unresolved), ...walk(rest, schemas, stack, unresolved) }
  }
  return walk(node, schemas, stack, unresolved)
}

function walk(node: JsonSchema, schemas: Readonly<Record<string, JsonSchema>>, stack: readonly string[], unresolved: Set<string>): JsonSchema {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(node)) {
    if (key === "properties" && isObject(value)) {
      out[key] = Object.fromEntries(Object.entries(value).map(([name, item]) => [name, deref(item as JsonSchema, schemas, stack, unresolved)]))
    } else if ((key === "items" || key === "additionalProperties" || key === "not") && isObject(value)) {
      out[key] = deref(value as JsonSchema, schemas, stack, unresolved)
    } else if ((key === "anyOf" || key === "oneOf" || key === "allOf") && Array.isArray(value)) {
      out[key] = value.map((item) => deref(item as JsonSchema, schemas, stack, unresolved))
    } else out[key] = value
  }
  return mergeAllOf(out as JsonSchema)
}

/** Folds an `allOf` of object shapes into one object schema; anything else is left as it is. */
function mergeAllOf(schema: JsonSchema): JsonSchema {
  const parts = schema.allOf as readonly JsonSchema[] | undefined
  if (!parts?.length) return schema
  if (!parts.every((part) => part.type === undefined || part.type === "object")) return schema
  const { allOf: _all, ...rest } = schema
  const properties: Record<string, JsonSchema> = { ...(rest.properties ?? {}) }
  const required = new Set<string>(rest.required ?? [])
  let additional = rest.additionalProperties
  for (const part of parts) {
    Object.assign(properties, part.properties ?? {})
    for (const key of part.required ?? []) required.add(key)
    if (part.additionalProperties === false) additional = false
  }
  return { ...rest, type: "object", properties, ...(required.size ? { required: [...required] } : {}), ...(additional === undefined ? {} : { additionalProperties: additional }) }
}

/** The schema at a path of property names, following objects, maps (`additionalProperties`) and object alternatives. */
export function schemaAt(root: JsonSchema, path: readonly string[]): JsonSchema | undefined {
  let node: JsonSchema | undefined = root
  for (const key of path) {
    if (!node) return undefined
    node = childSchema(node, key)
  }
  return node
}

export function childSchema(node: JsonSchema, key: string): JsonSchema | undefined {
  if (node.properties?.[key]) return node.properties[key]
  if (isObject(node.additionalProperties)) return node.additionalProperties as JsonSchema
  for (const alternative of (node.anyOf ?? node.oneOf ?? []) as readonly JsonSchema[]) {
    const found = childSchema(alternative, key)
    if (found) return found
  }
  return undefined
}

/**
 * The alternatives of a union with `null` removed. A setting such as `formatter` (`false` or a map) or `websearch`
 * (`false` or an object) is shown as the alternative its value matches.
 */
export function alternatives(schema: JsonSchema): readonly JsonSchema[] {
  return ((schema.anyOf ?? schema.oneOf ?? []) as readonly JsonSchema[]).filter((item) => item.type !== "null")
}

/**
 * For a union of object shapes told apart by a constant `type` (MCP servers: `local` or `remote`), the property and
 * the value each alternative carries. Undefined when the union is not discriminated that way.
 */
export function discriminator(schema: JsonSchema): { key: string; options: { value: string; schema: JsonSchema }[] } | undefined {
  const list = alternatives(schema)
  if (list.length < 2 || !list.every((item) => item.type === "object" && item.properties)) return undefined
  for (const key of Object.keys(list[0]!.properties ?? {})) {
    const options = list.map((item) => {
      const property = item.properties?.[key]
      const value = property?.const ?? (property?.enum?.length === 1 ? property.enum[0] : undefined)
      return typeof value === "string" ? { value, schema: item } : undefined
    })
    if (options.every(Boolean) && new Set(options.map((item) => item!.value)).size === options.length) return { key, options: options as { value: string; schema: JsonSchema }[] }
  }
  return undefined
}

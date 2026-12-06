/**
 * Search across every setting the server's schema describes: by readable name, raw key, description or path. Pure; the
 * page turns an entry into a place to jump to. Only what the schema states is indexed: nothing is described here that
 * the schema does not.
 */
import type { JsonSchema } from "../shared/core/options"
import { alternatives } from "./schema"

export interface SettingEntry {
  /** The setting's path in the document. */
  readonly path: readonly string[]
  /** The readable name. */
  readonly title: string
  /** The raw key path, as written in the file (`compaction.keep.tokens`). */
  readonly key: string
  /** The schema's own description; empty when it has none. */
  readonly description: string
}

/** The settings of an object schema, or of the object forms of a union. */
function propertiesOf(schema: JsonSchema): readonly [string, JsonSchema][] {
  const seen = new Set<string>()
  const out: [string, JsonSchema][] = []
  for (const form of [schema, ...alternatives(schema)]) {
    for (const [key, property] of Object.entries(form.properties ?? {})) {
      if (seen.has(key)) continue
      seen.add(key)
      out.push([key, property])
    }
  }
  return out
}

/**
 * Every named setting down to `depth` levels. Entries of a map the owner names (agents, providers, MCP servers) are
 * not indexed: the map itself is the setting.
 */
export function buildIndex(root: JsonSchema, title: (key: string, schema: JsonSchema) => string, depth = 4): SettingEntry[] {
  const out: SettingEntry[] = []
  const walk = (schema: JsonSchema, path: readonly string[]) => {
    for (const [key, property] of propertiesOf(schema)) {
      if (key.startsWith("$") || property.const !== undefined) continue
      const next = [...path, key]
      out.push({ path: next, title: property.title ?? title(key, property), key: next.join("."), description: (property.description ?? "").replace(/\s+/g, " ").trim() })
      if (next.length < depth) walk(property, next)
    }
  }
  walk(root, [])
  return out
}

const score = (entry: SettingEntry, word: string): number => {
  const title = entry.title.toLowerCase()
  const key = entry.key.toLowerCase()
  const last = entry.path[entry.path.length - 1]!.toLowerCase()
  if (title === word || last === word) return 100
  if (title.startsWith(word) || last.startsWith(word)) return 70
  if (title.split(/\s+/).some((part) => part.startsWith(word))) return 55
  if (title.includes(word) || key.includes(word)) return 40
  if (entry.description.toLowerCase().includes(word)) return 15
  return 0
}

/** Entries every word of the query matches, best first: name before key before description, shallower before deeper. */
export function search(entries: readonly SettingEntry[], query: string, limit = 12): SettingEntry[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const ranked: { entry: SettingEntry; points: number }[] = []
  for (const entry of entries) {
    let points = 0
    let all = true
    for (const word of words) {
      const found = score(entry, word)
      if (!found) {
        all = false
        break
      }
      points += found
    }
    if (all) ranked.push({ entry, points: points - entry.path.length })
  }
  return ranked.sort((a, b) => b.points - a.points || a.entry.key.localeCompare(b.entry.key)).slice(0, limit).map((item) => item.entry)
}

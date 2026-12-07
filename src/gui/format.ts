/**
 * Small pure helpers for the page: readable names for layers and keys, short value text, and where a value comes
 * from (provenance) with this window's unsaved draft in place of the saved file.
 */
import { titleCase } from "../core/descriptions"
import { type Provenance, provenance } from "../core/merge"
import type { Json, JsonObject } from "../shared/core/options"
import type { LayerView, Snapshot } from "../types"

/** Words written in capitals in a label. */
const ACRONYMS = new Set(["mcp", "lsp", "url", "uri", "api", "id", "json", "jsonc", "http", "https", "sse", "tui", "ui", "llm", "cli", "env", "ssh", "pem", "tls", "ttl", "cors", "fts", "vm", "ai", "pdf"])
/** Words with a spelling of their own. */
const NAMES: Readonly<Record<string, string>> = { oauth: "OAuth", codemode: "Code Mode", opencode: "OpenCode", sqlite: "SQLite", github: "GitHub", websearch: "web search", websocket: "WebSocket" }

/** `pruneNotificationType`, `tool_output` and `mcp` read "Prune Notification Type", "Tool Output" and "MCP". */
export const humanise = (key: string) => {
  const words = key.replace(/^\$/, "").replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim().toLowerCase()
  const text = words
    .split(" ")
    .map((word) => NAMES[word] ?? (ACRONYMS.has(word) ? word.toUpperCase() : word))
    .join(" ")
  return titleCase(text)
}

/** Providers whose names are not their identifiers in title case. */
const PROVIDERS: Readonly<Record<string, string>> = {
  opencode: "OpenCode", openai: "OpenAI", openrouter: "OpenRouter", "github-copilot": "GitHub Copilot", xai: "xAI", deepseek: "DeepSeek",
  "amazon-bedrock": "Amazon Bedrock", "google-vertex": "Google Vertex", lmstudio: "LM Studio", togetherai: "Together AI", zai: "Z.ai",
}

/** A provider's name for people: `openai` reads "OpenAI", `my-gateway` "My Gateway". */
export const providerLabel = (id: string) => PROVIDERS[id] ?? humanise(id)

/**
 * How an option of a list of choices reads: the schema's own label for it, a plain word with a capital (`manual`
 * reads "Manual"), and anything that looks like an identifier (`max_tokens`, `provider.use`, `2026-07-28`) as it is.
 * Only the label changes: the value written is the option itself.
 */
export function optionLabel(value: unknown, labels?: unknown): string {
  const key = String(value)
  const own = labels && typeof labels === "object" ? (labels as Record<string, unknown>)[key] : undefined
  if (typeof own === "string") return own
  if (key === "xhigh") return "X-High"
  return /^[a-z]+$/.test(key) ? key.charAt(0).toUpperCase() + key.slice(1) : key
}

/** One option of a select (see select.tsx). */
export interface Choice<T extends string> {
  readonly value: T
  readonly label: string
}

/** The key the app's select is given for an option, by position: never the option's own value. */
export const keyOf = (index: number) => `o${index}`

/** The option a key from the app's select stands for. */
export function choiceOf<T extends string>(options: readonly Choice<T>[], key: string): Choice<T> | undefined {
  const match = /^o(\d+)$/.exec(key)
  return match ? options[Number(match[1])] : undefined
}

/** A value as one short line. */
export function show(value: Json | undefined, limit = 80): string {
  const text = value === undefined ? "" : typeof value === "string" ? value : JSON.stringify(value)
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text
}

/**
 * A value in effect as short text for a note: small values as they are, a long object or list by how many entries it
 * has and what they are called, not as a truncated blob of JSON.
 */
export function describe(value: Json | undefined): string {
  if (value === undefined) return ""
  const whole = typeof value === "string" ? value : JSON.stringify(value)
  if (whole.length <= 60 || typeof value !== "object" || value === null) return show(value)
  if (Array.isArray(value)) return `${value.length} items`
  const keys = Object.keys(value)
  return `${keys.length} ${keys.length === 1 ? "entry" : "entries"} (${keys.slice(0, 4).join(", ")}${keys.length > 4 ? ", …" : ""})`
}

const tail = (path: string, parts: number) => path.split(/[\\/]/).slice(-parts).join("/")

/** A layer's short name: its kind, then the file's own name (with `.opencode/` when it is in that folder). */
export function layerName(t: (key: string, params?: Record<string, unknown>) => string, layer: Pick<LayerView, "kind" | "path" | "id">): string {
  const kind = t(`layer.${layer.kind}`)
  if (!layer.path || layer.kind === "environment" || layer.kind === "explicit") return kind
  if (layer.kind === "integration") return `${kind} ${tail(layer.path, 1)}`
  return `${kind} ${tail(layer.path, layer.kind === "project-dir" ? 2 : 1)}`
}

export interface Origin extends Provenance {
  /** Names of the earlier layers that set the unit. */
  readonly fromNames: readonly string[]
  /** Names of the later layers that set the unit. */
  readonly byNames: readonly string[]
}

/**
 * The layers' values in reading order, with `draft` in place of the edited file, and the edited file's index. Layers
 * the server did not read count as setting nothing, except the edited one, which it reads once saved.
 */
export function layerValues(snapshot: Snapshot, file: string, draft: JsonObject): { values: (Json | undefined)[]; at: number } {
  const at = snapshot.layers.findIndex((layer) => layer.editable && layer.path === file)
  return { at, values: snapshot.layers.map((layer, index) => (index === at ? draft : layer.read ? layer.server ?? layer.file : undefined)) }
}

export function originOf(
  t: (key: string, params?: Record<string, unknown>) => string,
  snapshot: Snapshot,
  values: readonly (Json | undefined)[],
  at: number,
  path: readonly string[],
): Origin | undefined {
  if (at < 0) return undefined
  const found = provenance(values, at, path)
  const name = (index: number) => layerName(t, snapshot.layers[index]!)
  return { ...found, fromNames: found.from.map(name), byNames: found.by.map(name) }
}

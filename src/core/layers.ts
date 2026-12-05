/**
 * The configuration documents for one location, in the server's reading order.
 *
 * The server's own list (`GET /api/config?location[directory]=…`) is the authority for what it read and accepted,
 * in what order. It leaves out two kinds of file the editor must still show: files that exist but were rejected
 * (they do not parse), and files that do not exist yet but can be created. Those are placed by the discovery
 * rules of 2.4.5 (docs/precedence.md):
 *
 *   global opencode.json < global opencode.jsonc < $OPENCODE_CONFIG
 *   < project files, outermost folder first, opencode.json before opencode.jsonc in each folder
 *   < project .opencode folders, outermost first, opencode.json before opencode.jsonc
 *   < $OPENCODE_CONFIG_CONTENT < managed system files
 */
import { dirname, normalize, relative, sep } from "node:path"
import type { JsonObject } from "../shared/core/options"
import type { LayerKind } from "../types"

export const FILE_NAMES = ["opencode.json", "opencode.jsonc"] as const
export const CONTENT_ID = "env:OPENCODE_CONFIG_CONTENT"

export interface ServerEntry {
  readonly type: "document" | "directory"
  readonly path?: string
  readonly info?: JsonObject
}

export interface Placed {
  readonly id: string
  readonly kind: LayerKind
  readonly path: string
  readonly read: boolean
  readonly server?: JsonObject
  readonly rank: number
}

const key = (path: string) => normalize(path).toLowerCase()
const inside = (path: string, folder: string) => {
  const rel = relative(folder, path)
  return rel !== "" && !rel.startsWith("..") && !/^[a-z]:/i.test(rel)
}

/** A rank that sorts paths the way the server reads them; entries the server lists keep its order among equals. */
export function classify(path: string, globalDir: string, location: string, managedDir: string): { kind: LayerKind; rank: number } {
  if (path === "") return { kind: "environment", rank: 900 }
  const file = key(path)
  const name = file.slice(file.lastIndexOf(sep) + 1)
  const jsonc = name.endsWith(".jsonc") ? 1 : 0
  if (managedDir && inside(path, managedDir)) return { kind: "managed", rank: 950 + jsonc }
  if (key(dirname(path)) === key(globalDir)) return { kind: "global", rank: 100 + jsonc }
  if (location && (key(dirname(path)) === key(location) || inside(path, location) || inside(location, dirname(path)) || inside(location, dirname(dirname(path))))) {
    const folder = dirname(path)
    const dotted = folder.toLowerCase().endsWith(`${sep}.opencode`)
    const base = dotted ? dirname(folder) : folder
    // Folders nearer the project come later; depth counts path parts so outer folders sort first.
    const depth = normalize(base).split(sep).filter(Boolean).length
    return dotted ? { kind: "project-dir", rank: 400 + depth * 2 + jsonc } : { kind: "project", rank: 200 + depth * 2 + jsonc }
  }
  return { kind: "explicit", rank: 150 }
}

/**
 * The documents for a location: the server's list, plus the global and project candidates it did not list (a file
 * it rejected, or one that can be created), each in its place.
 */
export function placeLayers(input: {
  readonly entries: readonly ServerEntry[]
  readonly globalDir: string
  readonly location: string
  readonly managedDir: string
}): Placed[] {
  const placed: Placed[] = []
  let lastRank = 0
  let integrations = 0
  for (const entry of input.entries) {
    if (entry.type !== "document") continue
    const path = entry.path ?? ""
    // A document without a path is an integration's (listed before any file) or $OPENCODE_CONFIG_CONTENT (after them).
    if (path === "" && lastRank === 0) {
      placed.push({ id: `integration:${integrations++}`, kind: "integration", path, read: true, server: entry.info ?? {}, rank: 10 })
      continue
    }
    const { kind, rank } = classify(path, input.globalDir, input.location, input.managedDir)
    // A managed file's `policies` are read first, the rest of it last: the server lists the same path twice.
    if (kind === "managed" && lastRank === 0) {
      placed.push({ id: `${path}#policies`, kind, path, read: true, server: entry.info ?? {}, rank: 5 })
      continue
    }
    // A file the rules cannot place (such as $OPENCODE_CONFIG) keeps the server's position.
    const effectiveRank = kind === "explicit" && rank < lastRank ? lastRank : rank
    lastRank = Math.max(lastRank, effectiveRank)
    placed.push({ id: path || CONTENT_ID, kind, path, read: true, server: entry.info ?? {}, rank: effectiveRank })
  }
  const listed = new Set(placed.map((item) => key(item.path)))
  const candidates = [
    ...FILE_NAMES.map((name) => `${input.globalDir}${sep}${name}`),
    ...(input.location ? FILE_NAMES.map((name) => `${input.location}${sep}${name}`) : []),
    ...(input.location ? FILE_NAMES.map((name) => `${input.location}${sep}.opencode${sep}${name}`) : []),
  ]
  for (const path of candidates) {
    if (listed.has(key(path))) continue
    const { kind, rank } = classify(path, input.globalDir, input.location, input.managedDir)
    placed.push({ id: path, kind, path, read: false, rank })
  }
  // A stable sort keeps the server's order between entries of equal rank.
  return placed.map((item, index) => ({ item, index })).sort((a, b) => a.item.rank - b.item.rank || a.index - b.index).map(({ item }) => item)
}

/** The folder Windows keeps managed (administrator) configuration in, as the 2.4.5 server looks for it. */
export function managedDir(platform: NodeJS.Platform = process.platform, env: NodeJS.ProcessEnv = process.env): string {
  if (platform === "darwin") return "/Library/Application Support/opencode"
  if (platform === "win32") return `${env.ProgramData || "C:\\ProgramData"}${sep}opencode`
  return "/etc/opencode"
}

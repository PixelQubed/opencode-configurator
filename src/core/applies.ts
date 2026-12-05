/**
 * When a saved change takes effect, as observed on OpenCode 2.4.5:
 *
 * - Configuration documents are watched. The server reloads a document within about two seconds of it being saved
 *   and publishes `config.updated`, then the parts that read it (agents, models, commands, MCP servers…) update.
 *   Observed in the isolated profile; see docs/qualification.md.
 * - Plugins listed in `plugins` are loaded or unloaded by the server after that reload, but the Desktop part of a
 *   plugin is only picked up when the Desktop app is relaunched.
 * - `service.json` is read when the background server starts: `opencode service restart` applies it.
 */
import type { ApplyNote } from "../types"

export function appliesFor(keys: readonly string[], service: boolean): ApplyNote[] {
  if (service) return keys.length ? [{ applies: "service-restart", keys }] : []
  const plugins = keys.filter((key) => key === "plugins")
  const rest = keys.filter((key) => key !== "plugins")
  return [...(rest.length ? [{ applies: "live" as const, keys: rest }] : []), ...(plugins.length ? [{ applies: "desktop-relaunch" as const, keys: plugins }] : [])]
}

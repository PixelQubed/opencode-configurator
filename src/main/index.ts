/**
 * The main-process entry: wires the configurator to the Desktop app's own server, storage and log, and tells open
 * windows when what they show may have changed (the server's configuration events, or a file in the global folder
 * changing on disk).
 */
import { type FSWatcher, watch } from "node:fs"
import { homedir } from "node:os"
import { join, resolve } from "node:path"
import type { MainContext } from "@opencode/plugin/gui/main"
import { Schema } from "effect"
import { Configurator as Ipc } from "../contract"
import { managedDir } from "../core/layers"
import type { HistoryEntry } from "../types"
import { Configurator } from "./configurator"
import { Sidecar } from "./sidecar"

/** The global folder as Desktop's environment names it; the server's own answer takes precedence when it has one. */
function globalDir(env: NodeJS.ProcessEnv = process.env): string {
  const chosen = env.OPENCODE_CONFIG_DIR?.trim()
  if (chosen) return resolve(chosen)
  return env.XDG_CONFIG_HOME ? join(env.XDG_CONFIG_HOME, "opencode") : join(homedir(), ".config", "opencode")
}

const json = <T>(value: T) => JSON.parse(JSON.stringify(value)) as Schema.Json

export function main(ctx: MainContext): void {
  const sidecar = new Sidecar(() => ctx.serverEndpoints.get("sidecar"))
  // Each entry records setting paths and non-credential values only (see src/core/history.ts).
  const history = ctx.storage.store("history", { schema: Schema.Array(Schema.Json), initial: [] })
  const configurator = new Configurator({
    sidecar,
    globalDir: globalDir(),
    managedDir: managedDir(),
    history: { get: () => history.value as unknown as readonly HistoryEntry[], set: (next) => history.set(json(next) as unknown as Schema.Json[]) },
  })

  let provider: { emit(name: "changed", data: { at: number }): void } | undefined
  let pending: ReturnType<typeof setTimeout> | undefined
  const changed = () => {
    if (pending) return
    pending = setTimeout(() => {
      pending = undefined
      provider?.emit("changed", { at: Date.now() })
    }, 400)
  }

  const stop = new AbortController()
  void sidecar.follow((type) => {
    // A reconnect may be a restarted (or upgraded) server, whose schema may differ.
    if (type === "stream.connected") configurator.forgetSchema()
    if (type === "stream.connected" || type.startsWith("config.") || type.startsWith("agent.") || type.startsWith("model.") || type.startsWith("provider.") || type.startsWith("command.") || type.startsWith("mcp.")) changed()
  }, stop.signal)
  let watcher: FSWatcher | undefined
  try {
    watcher = watch(globalDir(), (_, name) => {
      if (name && /^(opencode\.jsonc?|service\.json)$/.test(String(name))) changed()
    })
    watcher.on("error", () => watcher?.close())
  } catch {
    // No global folder yet: the server's events still report its view.
  }
  ctx.onCleanup(() => {
    stop.abort()
    watcher?.close()
    if (pending) clearTimeout(pending)
  })

  const logged = <T>(name: string, run: () => Promise<T>) =>
    run().catch((error: unknown) => {
      ctx.log.write("error", "configurator call failed", { method: name, error: error instanceof Error ? error.message : String(error) })
      throw error
    })

  provider = ctx.provide(Ipc, {
    snapshot: (input) => logged("snapshot", async () => json(await configurator.snapshot(input.location))),
    preview: (input) => logged("preview", async () => json(await configurator.preview(input))),
    save: (input) =>
      logged("save", async () => {
        const result = await configurator.save(input)
        // The file and outcome are logged; values never are.
        ctx.log.write(result.ok ? "info" : "warn", "configurator save", { file: input.file, ok: result.ok, error: result.error })
        if (result.ok) changed()
        return json(result)
      }),
    history: (input) => logged("history", async () => json(configurator.history(input.file))),
    rollback: (input) =>
      logged("rollback", async () => {
        const result = await configurator.rollback(input)
        ctx.log.write(result.ok ? "info" : "warn", "configurator rollback", { file: input.file, ok: result.ok, error: result.error })
        if (result.ok) changed()
        return json(result)
      }),
    mcpAction: (input) =>
      logged("mcpAction", async () => {
        const result = await configurator.mcpAction(input)
        ctx.log.write(result.ok ? "info" : "warn", "configurator MCP action", { name: input.name, action: input.action, ok: result.ok, status: result.server?.status ?? "", error: result.error })
        changed()
        return json(result)
      }),
  })
}

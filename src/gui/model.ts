/**
 * Window state: the snapshot the main process reads, the scope and file being edited, and one draft per file.
 * A draft keeps the value and file hash it started from, so the main process can refuse a save when the file changed
 * meanwhile and apply only the settings that changed. Nothing is written without a preview the owner confirms.
 *
 * Pattern adapted from OpenCode Extension Manager (src/gui/model.ts, MIT).
 */
import { createMemo, createSignal } from "solid-js"
import type { Context } from "@opencode/plugin/gui"
import { Configurator } from "../contract"
import type { Json, JsonObject } from "../shared/core/options"
import { same, withValue } from "../shared/gui/option-fields"
import type { HistoryEntry, LayerView, Preview, SaveResult, Snapshot, McpActionResult } from "../types"

const bridgeOf = (ctx: Context) => ctx.main(Configurator)

export interface Draft {
  /** The value the draft started from (masked), as the main process sent it. */
  readonly base: JsonObject
  readonly value: JsonObject
  /** The file's hash when the draft started; "" for a file that did not exist. */
  readonly hash: string
}

/** A file the page can edit: a configuration layer, or the service's own `service.json`. */
export interface Target {
  readonly file: string
  readonly saved: JsonObject | undefined
  readonly hash: string
  readonly service: boolean
  readonly parseError: string
}

export function createModel(ctx: Context) {
  const bridge = bridgeOf(ctx)
  const [snapshot, setSnapshot] = createSignal<Snapshot>()
  const [error, setError] = createSignal("")
  const [loading, setLoading] = createSignal(false)
  const [location, setLocationSignal] = createSignal("")
  const [chosen, setChosen] = createSignal("")
  const [drafts, setDrafts] = createSignal<ReadonlyMap<string, Draft>>(new Map())
  const message = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause))

  let reading: Promise<void> | undefined
  let again = false
  /** Re-reads everything; overlapping requests collapse into one more read. */
  function refresh(): Promise<void> {
    if (reading) {
      again = true
      return reading
    }
    setLoading(true)
    reading = (async () => {
      do {
        again = false
        try {
          const next = (await bridge.snapshot({ location: location() })) as unknown as Snapshot
          // The schema arrives as a new copy each time. Keep the one already shown while the server's version is the
          // same (the main process caches it by version), so the form is not rebuilt and open entries stay open.
          const previous = snapshot()?.schema
          setSnapshot(previous && next.schema && previous.version === next.schema.version ? { ...next, schema: previous } : next)
          setError("")
        } catch (cause) {
          setError(message(cause))
        }
      } while (again)
    })().finally(() => {
      reading = undefined
      setLoading(false)
    })
    return reading
  }

  let following = false
  function follow() {
    if (following) return
    following = true
    bridge.on("changed", () => void refresh())
  }

  function setLocation(next: string) {
    setLocationSignal(next)
    setChosen("")
    void refresh()
  }

  const editable = createMemo(() => (snapshot()?.layers ?? []).filter((layer) => layer.editable))
  /** The configuration file being edited: the chosen one, else the one the server would write to. */
  const layer = createMemo((): LayerView | undefined => {
    const list = editable()
    const wanted = list.find((item) => item.id === chosen())
    if (wanted) return wanted
    // The server's own choice: the last existing file of the innermost scope, else that scope's opencode.jsonc.
    const scoped = list.filter((item) => (location() ? item.kind === "project" : item.kind === "global"))
    return [...scoped].reverse().find((item) => item.exists) ?? scoped.find((item) => item.path.endsWith(".jsonc")) ?? list[0]
  })

  const targetOf = (view: LayerView | undefined): Target | undefined =>
    view && { file: view.path, saved: view.file, hash: view.hash, service: false, parseError: view.parseError }
  const target = createMemo(() => targetOf(layer()))
  const service = createMemo((): Target | undefined => {
    const value = snapshot()?.service
    return value && { file: value.path, saved: value.value, hash: value.hash, service: true, parseError: value.parseError }
  })

  /** What the page shows for a file: its draft, else what is saved. */
  const valueOf = (target: Target | undefined): JsonObject => (target ? drafts().get(target.file)?.value ?? target.saved ?? {} : {})
  const dirty = (target: Target | undefined) => {
    const draft = target && drafts().get(target.file)
    return Boolean(draft) && !same(draft!.value, draft!.base)
  }
  /** The file changed on disk after the draft started: a save would be refused. */
  const stale = (target: Target | undefined) => {
    const draft = target && drafts().get(target.file)
    return Boolean(draft) && dirty(target) && draft!.hash !== target!.hash
  }

  function put(target: Target, value: JsonObject) {
    const next = new Map(drafts())
    const draft = next.get(target.file)
    const base = draft?.base ?? target.saved ?? {}
    if (same(value, base)) next.delete(target.file)
    else next.set(target.file, { base, value, hash: draft?.hash ?? target.hash })
    setDrafts(next)
  }

  function set(target: Target, path: readonly string[], value: Json | undefined) {
    put(target, withValue(valueOf(target), path, value))
  }

  function discard(target: Target) {
    const next = new Map(drafts())
    next.delete(target.file)
    setDrafts(next)
  }

  const edit = (target: Target) => {
    const draft = drafts().get(target.file)
    return { location: location(), file: target.file, base: (draft?.base ?? target.saved ?? null) as Json, value: valueOf(target) as Json, hash: draft?.hash ?? target.hash }
  }

  async function preview(target: Target): Promise<Preview> {
    try {
      return (await bridge.preview(edit(target))) as unknown as Preview
    } catch (cause) {
      return { ok: false, error: message(cause), diff: [], changes: 0, applies: [] }
    }
  }

  async function save(target: Target): Promise<SaveResult> {
    let result: SaveResult
    try {
      result = (await bridge.save(edit(target))) as unknown as SaveResult
    } catch (cause) {
      result = { ok: false, error: message(cause), applies: [] }
    }
    if (result.ok) discard(target)
    await refresh()
    return result
  }

  /** Connects or disconnects a saved MCP server, then reads the server again. */
  async function mcpAction(name: string, action: "connect" | "disconnect"): Promise<McpActionResult> {
    let result: McpActionResult
    try {
      result = (await bridge.mcpAction({ location: location(), name, action })) as unknown as McpActionResult
    } catch (cause) {
      result = { ok: false, error: message(cause) }
    }
    await refresh()
    return result
  }

  async function history(file: string): Promise<HistoryEntry[]> {
    return (await bridge.history({ file })) as unknown as HistoryEntry[]
  }

  async function rollback(file: string, id: string): Promise<SaveResult> {
    let result: SaveResult
    try {
      result = (await bridge.rollback({ location: location(), file, id })) as unknown as SaveResult
    } catch (cause) {
      result = { ok: false, error: message(cause), applies: [] }
    }
    await refresh()
    return result
  }

  return {
    bridge,
    snapshot,
    error,
    loading,
    location,
    setLocation,
    editable,
    layer,
    choose: setChosen,
    target,
    service,
    valueOf,
    dirty,
    stale,
    put,
    set,
    discard,
    preview,
    save,
    history,
    rollback,
    mcpAction,
    refresh,
    follow,
  }
}

export type Model = ReturnType<typeof createModel>

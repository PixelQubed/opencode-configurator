/**
 * What the server itself says about models and MCP servers: the model catalogue (limits, prices, capabilities and
 * variants from `GET /api/model`), one model's facts next to where it is chosen, and an MCP server's connection
 * status with Connect and Disconnect, which change only the server's running state.
 */
import { For, Show, createMemo, createSignal } from "solid-js"
import type { Context } from "@opencode/plugin/gui"
import { type AvailableModel, formatModel, parseModel } from "../core/models"
import type { Json } from "../shared/core/options"
import type { AgentView, McpActionResult, McpView } from "../types"

type T = (key: string, params?: Record<string, unknown>) => string

const locale = (ctx: Context) => {
  try {
    return ctx.locale.locale()
  } catch {
    return undefined
  }
}

/** 200000 reads "200K" in English. */
export const tokens = (ctx: Context, value: number) => new Intl.NumberFormat(locale(ctx), { notation: "compact", maximumFractionDigits: 1 }).format(value)
const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const price = (ctx: Context, value: number) => new Intl.NumberFormat(locale(ctx), { style: "currency", currency: "USD", maximumFractionDigits: value < 1 ? 3 : 2 }).format(value)

/** A model's facts as short phrases: limits, price, capabilities, variants and status. */
export function modelFacts(ctx: Context, model: AvailableModel): string[] {
  const t = ctx.t as T
  const info = model.info
  if (!info) return []
  const out: string[] = []
  if (info.limit.context !== undefined) out.push(t("catalogue.context", { value: tokens(ctx, info.limit.context) }))
  if (info.limit.output !== undefined) out.push(t("catalogue.output", { value: tokens(ctx, info.limit.output) }))
  if (info.cost && (info.cost.input !== undefined || info.cost.output !== undefined)) {
    out.push(
      info.cost.input === 0 && info.cost.output === 0
        ? t("catalogue.free")
        : t("catalogue.price", { input: price(ctx, info.cost.input ?? 0), output: price(ctx, info.cost.output ?? 0) }),
    )
  }
  const inputs = info.input.filter((kind) => kind !== "text")
  if (inputs.length) out.push(t("catalogue.inputs", { kinds: inputs.join(", ") }))
  for (const flag of ["reasoning", "tools", "attachment"]) if (info.capabilities.includes(flag)) out.push(t(`catalogue.capability.${flag}`))
  if (model.variants.length) out.push(ctx.plural("catalogue.variants", model.variants.length))
  return out
}

/** A model's facts on one line, under a picker or a provider's model entry. */
export function ModelFacts(props: { ctx: Context; model: AvailableModel | undefined }) {
  const t = props.ctx.t as T
  return (
    <Show when={props.model}>
      {(model) => (
        <span class="cfg-help cfg-facts">
          <StatusTag ctx={props.ctx} model={model()} />
          {t("catalogue.server", { facts: modelFacts(props.ctx, model()).join(" · ") || t("catalogue.noFacts") })}
        </span>
      )}
    </Show>
  )
}

/** What the server reports for an agent: observed, not computed from the files. */
export function AgentFacts(props: { ctx: Context; agent: AgentView | undefined }) {
  const t = props.ctx.t as T
  const facts = (agent: AgentView) =>
    [
      ["primary", "subagent", "all"].includes(agent.mode) ? t(`agent.fact.mode.${agent.mode}`) : t("agent.fact.mode", { mode: agent.mode }),
      agent.model ? t("agent.fact.model", { model: `${agent.model.providerID}/${agent.model.id}${agent.model.variant ? `#${agent.model.variant}` : ""}` }) : "",
      props.ctx.plural("agent.fact.rules", agent.permissions.length),
      agent.hidden ? t("agent.fact.hidden") : "",
      agent.description,
    ].filter(Boolean)
  return (
    <span class="cfg-help cfg-facts">
      <Show when={props.agent} fallback={t("agent.unknown")}>
        {(agent) => t("agent.server", { facts: facts(agent()).join(" · ") })}
      </Show>
    </span>
  )
}

function StatusTag(props: { ctx: Context; model: AvailableModel }) {
  const t = props.ctx.t as T
  const status = () => props.model.info?.status
  return (
    <>
      <Show when={status() && status() !== "active"}>
        <span class="cfg-tag" data-tone={status() === "deprecated" ? "danger" : "warn"}>{t(`catalogue.status.${status()}`)}</span>{" "}
      </Show>
      <Show when={props.model.info && !props.model.info.enabled}>
        <span class="cfg-tag">{t("catalogue.disabled")}</span>{" "}
      </Show>
    </>
  )
}

/**
 * Every model the server can use here, by provider, with what it says about each. The facts are read-only; where the
 * page can edit the file, a model (and each of its reasoning variants) can be chosen as the `model` setting.
 */
export function ModelCatalogue(props: {
  ctx: Context
  models: readonly AvailableModel[]
  /** The `model` setting in the edited file. */
  current?: Json
  /** Sets the `model` setting; absent where nothing can be edited. */
  choose?: (value: Json) => void
}) {
  const ui = props.ctx.ui
  const t = props.ctx.t as T
  const ref = () => parseModel(props.current)
  const pick = (model: AvailableModel, variant?: string) => props.choose?.(formatModel({ providerID: model.providerID, model: model.modelID, ...(variant ? { variant } : {}), form: ref()?.form ?? "string" }))
  const chosen = (model: AvailableModel) => ref()?.providerID === model.providerID && ref()?.model === model.modelID
  const variant = (model: AvailableModel) => (chosen(model) ? ref()?.variant : undefined)
  const [filter, setFilter] = createSignal("")
  const groups = createMemo(() => {
    const words = filter().trim().toLowerCase().split(/\s+/).filter(Boolean)
    const shown = props.models.filter((model) => {
      const text = `${model.providerID}/${model.modelID} ${model.name} ${model.info?.family ?? ""}`.toLowerCase()
      return words.every((word) => text.includes(word))
    })
    const byProvider = new Map<string, AvailableModel[]>()
    for (const model of [...shown].sort((a, b) => a.name.localeCompare(b.name))) byProvider.set(model.providerID, [...(byProvider.get(model.providerID) ?? []), model])
    return [...byProvider.entries()].sort(([a], [b]) => a.localeCompare(b))
  })
  return (
    <div class="cfg-card cfg-pad">
      <input class="cfg-input cfg-search" type="search" value={filter()} placeholder={t("catalogue.filter")} aria-label={t("catalogue.filter")} onInput={(event) => setFilter(event.currentTarget.value)} />
      <Show when={groups().length > 0} fallback={<p class="cfg-muted">{props.models.length ? t("catalogue.noMatch") : t("model.none")}</p>}>
        <For each={groups()}>
          {([provider, models]) => (
            <section class="cfg-catalogue" aria-label={provider}>
              <h5 class="cfg-label">{t("catalogue.provider", { provider, count: models.length })}</h5>
              <ul>
                <For each={models}>
                  {(model) => (
                    <li>
                      <span class="cfg-entry-name">{model.name}</span> <span class="cfg-mono cfg-muted">{model.providerID}/{model.modelID}</span> <StatusTag ctx={props.ctx} model={model} />
                      <Show when={chosen(model)}>
                        <span class="cfg-tag" data-tone="info">{t("catalogue.current")}</span>
                      </Show>
                      {/* A line of its own, so it starts with a capital. */}
                      <span class="cfg-help cfg-facts">{capitalise(modelFacts(props.ctx, model).join(" · "))}</span>
                      <Show when={props.choose}>
                        <span class="cfg-model-actions" role="group" aria-label={t("catalogue.use.group", { model: model.name })}>
                          <ui.Button size="small" variant="ghost" disabled={chosen(model) && !variant(model)} onClick={() => pick(model)}>
                            {t("catalogue.use")}
                          </ui.Button>
                          <For each={model.variants}>
                            {(name) => (
                              <ui.Button size="small" variant="ghost" disabled={variant(model) === name} onClick={() => pick(model, name)}>
                                {t("catalogue.use.variant", { variant: name })}
                              </ui.Button>
                            )}
                          </For>
                        </span>
                      </Show>
                    </li>
                  )}
                </For>
              </ul>
            </section>
          )}
        </For>
      </Show>
    </div>
  )
}

const TONES: Record<McpView["status"], string | undefined> = { connected: "success", pending: "info", disabled: undefined, failed: "danger", needs_auth: "warn", unknown: undefined }

export function McpStatusTag(props: { ctx: Context; server: McpView | undefined }) {
  const t = props.ctx.t as T
  return (
    <Show when={props.server}>
      {(server) => (
        <span class="cfg-tag" data-tone={TONES[server().status]}>
          {t(`mcp.status.${server().status}`)}
        </span>
      )}
    </Show>
  )
}

/**
 * An MCP server's status as the running server reports it, with Connect (or Reconnect) and Disconnect. These act on
 * the saved settings; unsaved edits to the entry apply once saved.
 */
export function McpControls(props: {
  ctx: Context
  server: McpView | undefined
  /** The entry differs from what is saved. */
  dirty: boolean
  act: (action: "connect" | "disconnect") => Promise<McpActionResult>
}) {
  const ui = props.ctx.ui
  const t = props.ctx.t as T
  const [busy, setBusy] = createSignal<"connect" | "disconnect" | undefined>()
  const [result, setResult] = createSignal<McpActionResult | undefined>()
  const run = async (action: "connect" | "disconnect") => {
    setBusy(action)
    try {
      const outcome = await props.act(action)
      setResult(outcome)
      const failed = !outcome.ok || outcome.server?.status === "failed" || outcome.server?.status === "needs_auth"
      props.ctx.toast.show({
        title: outcome.ok ? t(`mcp.done.${action}`, { status: outcome.server ? t(`mcp.status.${outcome.server.status}`) : "" }) : t("mcp.failed"),
        description: outcome.ok ? outcome.server?.error ?? "" : outcome.error,
        variant: failed ? "error" : "success",
        duration: failed ? 12_000 : 6_000,
      })
    } finally {
      setBusy(undefined)
    }
  }
  const server = () => result()?.server ?? props.server
  return (
    <div class="cfg-mcp" role="group" aria-label={t("mcp.group")}>
      <Show when={server()} fallback={<p class="cfg-help">{t("mcp.notListed")}</p>}>
        {(current) => (
          <>
            <div class="cfg-mcp-row">
              <span class="cfg-label">{t("mcp.statusLabel")}</span>
              <McpStatusTag ctx={props.ctx} server={current()} />
              <span class="cfg-spacer" />
              <ui.Button size="small" variant="neutral" busy={busy() === "connect"} disabled={Boolean(busy())} onClick={() => void run("connect")}>
                {current().status === "connected" ? t("mcp.reconnect") : t("mcp.connect")}
              </ui.Button>
              <ui.Button size="small" variant="ghost" busy={busy() === "disconnect"} disabled={Boolean(busy()) || current().status === "disabled"} onClick={() => void run("disconnect")}>
                {t("mcp.disconnect")}
              </ui.Button>
            </div>
            <Show when={current().error}>
              <p class="cfg-issue" data-tone={current().status === "failed" ? "danger" : "warn"} role="status">
                {current().error}
              </p>
            </Show>
            <Show when={result() && !result()!.ok}>
              <p class="cfg-issue" data-tone="danger" role="status">
                {result()!.error}
              </p>
            </Show>
            <p class="cfg-help">{props.dirty ? t("mcp.unsaved") : t("mcp.runtime")}</p>
          </>
        )}
      </Show>
    </div>
  )
}

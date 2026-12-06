/**
 * Where a setting's value comes from: every file the server reads, in precedence order, what each contributes, and
 * why the value in effect is in effect. The value in effect is computed here from the files by the server's own merge
 * rule; the server reports no combined value, so the dialog says that instead of presenting it as observed.
 */
import { For, Show } from "solid-js"
import type { Context } from "@opencode/plugin/gui"
import { trace } from "../core/merge"
import type { Json, JsonSchema } from "../shared/core/options"
import type { LayerView, Snapshot } from "../types"
import { type Badge, badgeOf, storyOf } from "./form"
import { type Origin, layerName, show } from "./format"

type T = (key: string, params?: Record<string, unknown>) => string

export interface Inspection {
  readonly name: string
  readonly path: readonly string[]
  readonly schema: JsonSchema
  readonly snapshot: Snapshot
  /** Every layer's value in reading order, with the draft in place of the edited file. */
  readonly values: readonly (Json | undefined)[]
  /** Index of the edited layer. */
  readonly at: number
  readonly origin: Origin
  /** The edited setting differs from the saved file. */
  readonly modified: boolean
  /** Switches the page to editing this layer's file. */
  readonly edit: (layer: LayerView) => void
}

export function openInspection(ctx: Context, input: Inspection) {
  const t = ctx.t as T
  const ui = ctx.ui
  const { origin, schema, snapshot } = input
  const badge: Badge = badgeOf(origin, schema)
  const parts = trace(input.values, input.path)
  const verified = origin.rule.verified
  const effective = () => (origin.effective === undefined ? t("inspect.effective.none") : show(origin.effective, 400))

  const role = (layer: LayerView, index: number, found: (typeof parts)[number]) => {
    if (index !== input.at && !layer.read) return layer.exists ? t("inspect.role.unread") : t("inspect.role.missing")
    return t(`inspect.role.${found.role}`)
  }

  ctx.dialogs.open((dialog) => (
    <ui.Dialog
      title={t("inspect.title", { name: input.name })}
      description={input.path.join(".")}
      size="large"
      footer={
        <ui.Button variant="ghost" onClick={() => dialog.close()}>
          {t("close")}
        </ui.Button>
      }
    >
      <div class="cfg-inspect">
        <div class="cfg-inspect-head">
          <span class="cfg-tag" data-tone={({ default: undefined, unset: undefined, configured: "info", overridden: "warn", inherited: "accent", adds: "info", elsewhere: "warn" } as const)[badge]}>{t(`state.${badge}`)}</span>
          <Show when={input.modified}>
            <span class="cfg-tag" data-tone="accent">{t("state.modified")}</span>
          </Show>
          <span>{storyOf(t, origin, schema, input.path)}</span>
        </div>

        <dl class="cfg-i-facts">
          <dt>{t("inspect.effective")}</dt>
          <dd>
            <span class="cfg-mono">{effective()}</span>
            <span class="cfg-muted">{verified ? t("inspect.basis.verified") : t("inspect.basis.unverified")}</span>
            <span class="cfg-muted">{t(`inspect.rule.${origin.rule.kind}`)}</span>
          </dd>
          <dt>{t("state.default")}</dt>
          <dd>{schema.default !== undefined ? t("inspect.default", { value: show(schema.default, 200) }) : t("inspect.default.none")}</dd>
        </dl>

        <p class="cfg-muted">{t("inspect.order")}</p>
        <ol class="cfg-i-sources">
          <For each={parts}>
            {(found, index) => {
              const layer = snapshot.layers[found.index]!
              const mine = found.index === input.at
              return (
                <li data-role={found.role} data-mine={mine ? "" : undefined}>
                  <div class="cfg-i-source-text">
                    <span class="cfg-i-source-name">
                      {layerName(t, layer)}
                      <Show when={mine}>
                        <span class="cfg-tag" data-tone="info">{t("inspect.editing")}</span>
                      </Show>
                      <Show when={mine && input.modified}>
                        <span class="cfg-tag" data-tone="accent">{t("inspect.draft")}</span>
                      </Show>
                    </span>
                    <span class="cfg-mono cfg-muted cfg-i-source-path">{layer.path}</span>
                    <span class="cfg-i-source-role" data-role={found.role}>{role(layer, found.index, found)}</span>
                    <Show when={found.value !== undefined}>
                      <span class="cfg-mono cfg-i-source-value">{t("inspect.value", { value: show(found.value, 200) })}</span>
                    </Show>
                  </div>
                  <div class="cfg-i-source-actions">
                    <Show when={layer.editable && layer.exists && !mine}>
                      <ui.Button
                        size="small"
                        variant="neutral"
                        onClick={() => {
                          dialog.close()
                          input.edit(layer)
                        }}
                      >
                        {t("inspect.edit")}
                      </ui.Button>
                    </Show>
                    <Show when={ctx.desktop && layer.exists && layer.kind !== "environment"}>
                      <ui.Button size="small" variant="ghost" onClick={() => void ctx.desktop!.reveal(layer.path)}>
                        {t("inspect.reveal")}
                      </ui.Button>
                    </Show>
                  </div>
                </li>
              )
            }}
          </For>
        </ol>
      </div>
    </ui.Dialog>
  ))
}

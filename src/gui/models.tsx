/**
 * The model picker: the models the server can use at this scope, grouped by provider, with the reasoning variants
 * each model offers. A reference the server cannot resolve is kept and flagged, never silently replaced, and the
 * spelling the file uses ("provider/model#variant" or an object) is kept.
 */
import { Show, createMemo, createSignal } from "solid-js"
import type { Context } from "@opencode/plugin/gui"
import { type AvailableModel, availability, formatModel, parseModel } from "../core/models"
import { alternatives } from "../core/schema"
import { ModelFacts } from "./catalogue"
import { optionLabel, providerLabel } from "./format"
import { Select } from "./select"
import type { Json, JsonSchema } from "../shared/core/options"

type T = (key: string, params?: Record<string, unknown>) => string

/** The "default variant" option's value: an empty value shows as nothing chosen in the Select. */
const NO_VARIANT = "@default"

/** A model reference: text, or an object of `providerID` and `model`. */
export function isModelSchema(schema: JsonSchema): boolean {
  const options = alternatives(schema)
  return options.some((option) => option.type === "string") && options.some((option) => Boolean(option.properties?.providerID && option.properties?.model))
}

export function ModelPicker(props: { ctx: Context; label: string; value: Json | undefined; models: readonly AvailableModel[]; set: (value: Json | undefined) => void }) {
  const ui = props.ctx.ui
  const t = props.ctx.t as T
  const ref = createMemo(() => parseModel(props.value))
  const [typing, setTyping] = createSignal(false)
  const sorted = createMemo(() => [...props.models].sort((a, b) => a.providerID.localeCompare(b.providerID) || a.name.localeCompare(b.name)))
  const key = (providerID: string, model: string) => `${providerID}/${model}`
  const current = () => (ref() ? key(ref()!.providerID, ref()!.model) : undefined)
  const options = createMemo(() => {
    // The model's name and its provider's; the identifier written to the file is in the catalogue and the field's text form.
    const list = sorted().map((model) => ({ value: key(model.providerID, model.modelID), label: `${model.name} — ${providerLabel(model.providerID)}` }))
    const value = current()
    return value && !list.some((item) => item.value === value) ? [{ value, label: `${value} ⚠` }, ...list] : list
  })
  const chosen = () => props.models.find((model) => ref() && model.providerID === ref()!.providerID && model.modelID === ref()!.model)
  const state = () => (ref() ? availability(ref()!, props.models) : "available")
  const pick = (value: string) => {
    const slash = value.indexOf("/")
    const providerID = value.slice(0, slash)
    const model = value.slice(slash + 1)
    const next = props.models.find((item) => item.providerID === providerID && item.modelID === model)
    const variant = ref()?.variant && next?.variants.includes(ref()!.variant!) ? ref()!.variant : undefined
    props.set(formatModel({ providerID, model, variant, form: ref()?.form ?? "string" }))
  }
  const variants = () => {
    const list = chosen()?.variants ?? []
    const value = ref()?.variant
    return [{ value: NO_VARIANT, label: t("model.noVariant") }, ...list.map((item) => ({ value: item, label: optionLabel(item) })), ...(value && !list.includes(value) ? [{ value, label: `${value} ⚠` }] : [])]
  }
  const setVariant = (variant: string) => {
    const value = ref()
    if (value) props.set(formatModel({ ...value, variant: variant && variant !== NO_VARIANT ? variant : undefined }))
  }
  const text = () => (typeof props.value === "string" ? props.value : ref() ? `${current()}${ref()!.variant ? `#${ref()!.variant}` : ""}` : "")
  const typed = (raw: string) => {
    const value = raw.trim()
    if (!value) return props.set(undefined)
    const parsed = parseModel(value)
    props.set(parsed && ref()?.form === "object" ? formatModel({ ...parsed, form: "object" }) : value)
  }
  return (
    <div class="cfg-model">
      <div class="cfg-model-row">
        <Show
          when={!typing() && props.models.length > 0}
          fallback={<input class="cfg-input cfg-mono" spellcheck={false} value={text()} placeholder="provider/model#variant" aria-label={t("model.text")} onChange={(event) => typed(event.currentTarget.value)} />}
        >
          <Select ui={ui} label={props.label} value={current()} placeholder={t("model.choose")} options={options()} invalid={state() !== "available"} onChange={pick} />
          <Show when={ref() && (chosen()?.variants.length || ref()!.variant)}>
            <Select ui={ui} label={t("model.variant")} value={ref()?.variant ?? NO_VARIANT} options={variants()} invalid={state() === "unknown-variant"} onChange={setVariant} />
          </Show>
        </Show>
        <ui.Tooltip value={typing() ? t("model.list") : t("model.text")}>
          <ui.IconButton icon={typing() ? "bullet-list" : "pencil-line"} size="small" variant="ghost" label={typing() ? t("model.list") : t("model.text")} disabled={props.models.length === 0} onClick={() => setTyping(!typing())} />
        </ui.Tooltip>
      </div>
      <Show when={ref() && state() !== "available"}>
        <span class="cfg-issue" data-tone="warn">
          {t(`model.unavailable.${state()}`, { model: current(), provider: ref()!.providerID, variant: ref()!.variant ?? "" })}
        </span>
      </Show>
      <Show when={props.models.length === 0}>
        <span class="cfg-help">{t("model.none")}</span>
      </Show>
      <ModelFacts ctx={props.ctx} model={chosen()} />
    </div>
  )
}

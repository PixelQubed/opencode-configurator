/**
 * The pending-changes bar: what is unsaved in the edited file, where it would be saved, what is wrong with it, what
 * a higher-priority file would override and when each change takes effect. Discard, preview the diff (read-only) or
 * review and save.
 */
import { For, Show, createSignal } from "solid-js"
import type { Context } from "@opencode/plugin/gui"
import { appliesFor } from "../core/applies"
import { changedPaths } from "../core/changes"
import type { Issue } from "../shared/core/options"
import type { Preview } from "../types"
import { type Origin, humanise } from "./format"
import type { Model, Target } from "./model"

type T = (key: string, params?: Record<string, unknown>) => string

const fileName = (file: string) => file.split(/[\\/]/).slice(-2).join("/")
/** A JSON pointer as a path. */
const fromPointer = (pointer: string) => pointer.split("/").slice(1).map((part) => part.replace(/~1/g, "/").replace(/~0/g, "~"))

export function PendingBar(props: {
  ctx: Context
  model: Model
  target: Target
  issues: readonly Issue[]
  origin: (path: readonly string[]) => Origin | undefined
  /** Shows a setting on its tab; absent where there is nothing to jump to. */
  jump?: (path: readonly string[]) => void
}) {
  const ui = props.ctx.ui
  const t = props.ctx.t as T
  const draft = () => props.model.valueOf(props.target)
  const changes = () => changedPaths(props.target.saved ?? {}, draft())
  const scope = () => (props.target.service ? t("service.title") : props.model.location() ? t("scope.project", { name: props.model.location() }) : t("scope.global"))
  const errors = () => props.issues.filter((issue) => !issue.undeclared)
  const warnings = () => props.issues.filter((issue) => issue.undeclared)
  /** Changed settings a later file replaces: saving them here changes nothing in effect. */
  const overridden = () =>
    props.target.service
      ? []
      : changes().flatMap((path) => {
          const found = props.origin(path)
          return found?.state === "overridden" ? [{ path, name: humanise(path[path.length - 1]!), by: found.byNames.join(", ") }] : []
        })
  const applies = () => appliesFor([...new Set(changes().map((path) => path[0]!))], props.target.service)
  const first = (path: readonly string[] | undefined) => (path && props.jump ? () => props.jump!(path) : undefined)

  const Note = (note: { tone: "danger" | "warn" | "info"; text: string; show?: () => void }) => (
    <li data-tone={note.tone}>
      <span>{note.text}</span>
      <Show when={note.show}>
        <ui.Button size="small" variant="ghost" onClick={() => note.show!()}>
          {t("pending.show")}
        </ui.Button>
      </Show>
    </li>
  )

  return (
    <Show when={props.model.dirty(props.target)}>
      <div class="cfg-savebar cfg-pending" role="region" aria-label={t("save.title", { file: fileName(props.target.file) })}>
        <div class="cfg-pending-main">
          <Show
            when={!props.model.stale(props.target)}
            fallback={
              <>
                <span class="cfg-grow" data-tone="warn">{t("save.stale", { file: fileName(props.target.file) })}</span>
                <ui.Button size="small" variant="neutral" onClick={() => props.model.discard(props.target)}>
                  {t("save.reload")}
                </ui.Button>
              </>
            }
          >
            <span class="cfg-grow cfg-pending-summary">
              <strong>{props.ctx.plural("pending.changes", changes().length)}</strong>
              <span class="cfg-muted">{t("pending.target", { scope: scope(), file: fileName(props.target.file) })}</span>
            </span>
            <ui.Button size="small" variant="ghost" onClick={() => props.model.discard(props.target)}>
              {t("save.discard")}
            </ui.Button>
            <ui.Button size="small" variant="neutral" onClick={() => void review(props.ctx, props.model, props.target, "preview")}>
              {t("pending.preview")}
            </ui.Button>
            <ui.Button size="small" variant="contrast" icon="check" onClick={() => void review(props.ctx, props.model, props.target, "save")}>
              {t("save.review")}
            </ui.Button>
          </Show>
        </div>
        <Show when={!props.model.stale(props.target)}>
          <ul class="cfg-pending-notes">
            <Show when={errors().length > 0}>
              <Note tone="danger" text={`${props.ctx.plural("pending.errors", errors().length)}: ${errors()[0]!.path} ${errors()[0]!.message}`} show={first(errors()[0] && fromPointer(errors()[0]!.path))} />
            </Show>
            <Show when={warnings().length > 0}>
              <Note tone="warn" text={`${props.ctx.plural("pending.warnings", warnings().length)}: ${warnings()[0]!.path} ${t("field.unknown")}`} show={first(warnings()[0] && fromPointer(warnings()[0]!.path))} />
            </Show>
            <Show when={overridden().length > 0}>
              <Note
                tone="warn"
                text={props.ctx.plural("pending.overridden", overridden().length, { list: overridden().map((item) => `${item.name} (${item.by})`).join(", ") })}
                show={first(overridden()[0]?.path)}
              />
            </Show>
            <For each={applies()}>{(note) => <Note tone={note.applies === "live" ? "info" : "warn"} text={t(`applies.${note.applies}`, { keys: note.keys.join(", ") })} />}</For>
          </ul>
        </Show>
      </div>
    </Show>
  )
}

/**
 * Shows the main process's preview of a save: the diff and when it applies. `save` offers to save it; `preview` is
 * read-only.
 */
export async function review(ctx: Context, model: Model, target: Target, mode: "preview" | "save") {
  const t = ctx.t as T
  const preview = await model.preview(target)
  const name = fileName(target.file)
  if (!preview.ok) {
    ctx.toast.show({ title: t("save.refused", { error: preview.error }), variant: "error", duration: 12_000 })
    return
  }
  ctx.dialogs.open((dialog) => {
    const ui = ctx.ui
    const [saving, setSaving] = createSignal(false)
    const confirm = async () => {
      setSaving(true)
      const result = await model.save(target)
      setSaving(false)
      dialog.close()
      ctx.toast.show(
        result.ok
          ? { title: t("save.done", { file: name }), description: result.applies.map((note) => t(`applies.${note.applies}`, { keys: note.keys.join(", ") })).join(" "), variant: "success", duration: 10_000 }
          : { title: t("save.refused", { error: result.error }), variant: "error", duration: 12_000 },
      )
    }
    return (
      <ui.Dialog
        title={t(mode === "save" ? "save.title" : "pending.preview.title", { file: name })}
        description={target.file}
        size="large"
        footer={
          mode === "save" ? (
            <>
              <ui.Button variant="ghost" onClick={() => dialog.close()}>
                {t("cancel")}
              </ui.Button>
              <ui.Button variant="contrast" busy={saving()} disabled={saving()} onClick={() => void confirm()}>
                {saving() ? t("save.saving") : t("save.confirm")}
              </ui.Button>
            </>
          ) : (
            <ui.Button variant="ghost" onClick={() => dialog.close()}>
              {t("close")}
            </ui.Button>
          )
        }
      >
        <div class="cfg-preview">
          <Show when={mode === "preview"}>
            <p class="cfg-muted">{t("pending.preview.note")}</p>
          </Show>
          <For each={preview.applies}>
            {(note) => (
              <p class="cfg-banner" data-tone={note.applies === "live" ? "info" : "warn"}>
                {t(`applies.${note.applies}`, { keys: note.keys.join(", ") })}
              </p>
            )}
          </For>
          <h4 class="cfg-heading">{t("save.diff")}</h4>
          <Diff ctx={ctx} preview={preview} />
        </div>
      </ui.Dialog>
    )
  })
}

function Diff(props: { ctx: Context; preview: Preview }) {
  const t = props.ctx.t as T
  return (
    <Show when={props.preview.diff.some((line) => line.kind === "add" || line.kind === "remove")} fallback={<p class="cfg-muted">{t("save.diff.none")}</p>}>
      <pre class="cfg-diff" aria-label={t("save.diff")}>
        <For each={props.preview.diff}>
          {(line) => (
            <div data-kind={line.kind}>
              <span aria-hidden="true">{line.kind === "add" ? "+" : line.kind === "remove" ? "−" : line.kind === "gap" ? "⋯" : " "}</span>
              {line.kind === "gap" ? "" : line.text}
            </div>
          )}
        </For>
      </pre>
    </Show>
  )
}

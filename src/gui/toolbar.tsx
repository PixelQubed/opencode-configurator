/**
 * The configuration toolbar: scope, the file being edited (by name, with its path in a tooltip and a menu to copy it
 * or show it in the file manager) and a search across every setting. One compact row, wrapping when narrow.
 */
import { For, Show, createMemo, createSignal, createUniqueId } from "solid-js"
import type { Context } from "@opencode/plugin/gui"
import { type SettingEntry, search } from "../core/search"
import type { LayerView, Snapshot } from "../types"
import type { Model } from "./model"
import { Select } from "./select"

type T = (key: string, params?: Record<string, unknown>) => string

/** The global scope's option value: the model calls it "", which the Select shows as nothing chosen. */
const GLOBAL = "@global"

const baseName = (path: string) => path.split(/[\\/]/).pop() ?? path
const lastTwo = (path: string) => path.split(/[\\/]/).slice(-2).join("/")

export function Toolbar(props: {
  ctx: Context
  model: Model
  snapshot: Snapshot
  entries: readonly SettingEntry[]
  /** Where a setting lives, for its search result: the tab and the group in it. */
  where: (path: readonly string[]) => string
  jump: (path: readonly string[]) => void
}) {
  const ui = props.ctx.ui
  const t = props.ctx.t as T
  const scopes = () => [
    { value: GLOBAL, label: t("scope.global") },
    // A project by its folder's name; with its parent folder when another project has the same name.
    ...props.snapshot.projects.map((project) => {
      const twin = props.snapshot.projects.some((other) => other !== project && baseName(other.directory) === baseName(project.directory))
      return { value: project.directory, label: t("scope.project", { name: twin ? lastTwo(project.directory) : baseName(project.directory) }) }
    }),
  ]
  const editable = () => props.model.editable()
  /** A file's own name; with its folder when another editable file has the same name. */
  const fileName = (layer: LayerView) => (editable().filter((other) => baseName(other.path) === baseName(layer.path)).length > 1 ? lastTwo(layer.path) : baseName(layer.path))
  const files = () =>
    editable().map((layer) => {
      const notes = [!layer.exists ? t("file.new") : "", layer.exists && !layer.read ? t("file.notRead") : ""].filter(Boolean)
      return { value: layer.id, label: `${fileName(layer)}${notes.length ? ` (${notes.join(", ")})` : ""}` }
    })
  const current = () => props.model.layer()

  const copy = async (path: string) => {
    try {
      await props.ctx.system.copy(path)
      props.ctx.toast.show({ title: t("file.copied"), variant: "success", duration: 3_000 })
    } catch {
      props.ctx.toast.show({ title: t("file.copyFailed"), variant: "error" })
    }
  }
  const menu = () => {
    const layer = current()
    if (!layer) return []
    const desktop = props.ctx.desktop
    return [
      { label: t("file.copyPath"), icon: "copy" as const, onSelect: () => void copy(layer.path) },
      ...(desktop ? [{ label: t("file.reveal"), icon: "folder" as const, onSelect: () => void desktop.reveal(layer.path) }] : []),
      ...(desktop && layer.exists ? [{ label: t("file.open"), icon: "open-file" as const, onSelect: () => void desktop.launch(layer.path) }] : []),
    ]
  }

  return (
    <div class="cfg-toolbar" role="toolbar" aria-label={t("toolbar.label")}>
      <div class="cfg-tb-group">
        <span class="cfg-tb-label">{t("scope.label")}</span>
        <Select ui={ui} placement="bottom-start" label={t("scope.label")} value={props.model.location() || GLOBAL} options={scopes()} onChange={(next) => props.model.setLocation(next === GLOBAL ? "" : next)} />
      </div>
      <div class="cfg-tb-group">
        <span class="cfg-tb-label">{t("file.short")}</span>
        <ui.Tooltip
          placement="bottom"
          value={
            <span class="cfg-tip">
              <span class="cfg-mono">{current()?.path}</span>
              <Show when={props.snapshot.server.version}>
                <span>{t("server.version", { version: props.snapshot.server.version })}</span>
              </Show>
            </span>
          }
        >
          <Select ui={ui} placement="bottom-start" label={t("file.label")} value={current()?.id} options={files()} onChange={(next) => props.model.choose(next)} />
        </ui.Tooltip>
        <Show when={menu().length > 0}>
          <ui.Menu label={t("file.actions")} items={menu()} />
        </Show>
        <Show when={current()?.secrets}>
          {(count) => <span class="cfg-tag" data-tone="info">{props.ctx.plural("file.secrets", count())}</span>}
        </Show>
      </div>
      <SearchBox ctx={props.ctx} entries={props.entries} where={props.where} jump={props.jump} />
    </div>
  )
}

/** Search across every tab by name, raw key or description; choosing a result opens its tab and shows the setting. */
function SearchBox(props: { ctx: Context; entries: readonly SettingEntry[]; where: (path: readonly string[]) => string; jump: (path: readonly string[]) => void }) {
  const t = props.ctx.t as T
  const id = createUniqueId()
  const [query, setQuery] = createSignal("")
  const [active, setActive] = createSignal(0)
  const [open, setOpen] = createSignal(false)
  const results = createMemo(() => search(props.entries, query()))
  const shown = () => open() && query().trim().length > 0
  const choose = (entry: SettingEntry | undefined) => {
    if (!entry) return
    setOpen(false)
    setQuery("")
    props.jump(entry.path)
  }
  const move = (step: number) => setActive((index) => (results().length ? (index + step + results().length) % results().length : 0))
  return (
    <div class="cfg-search-box">
      <input
        class="cfg-input"
        type="search"
        role="combobox"
        aria-expanded={shown()}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={shown() && results().length ? `${id}-${active()}` : undefined}
        aria-label={t("search.label")}
        placeholder={t("search.placeholder")}
        autocomplete="off"
        spellcheck={false}
        value={query()}
        onInput={(event) => {
          setQuery(event.currentTarget.value)
          setActive(0)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") (event.preventDefault(), setOpen(true), move(1))
          else if (event.key === "ArrowUp") (event.preventDefault(), move(-1))
          else if (event.key === "Enter" && shown()) (event.preventDefault(), choose(results()[active()]))
          else if (event.key === "Escape") (setOpen(false), event.currentTarget.value && (setQuery(""), event.stopPropagation()))
        }}
      />
      <Show when={shown()}>
        {/* Options take no focus (mouse down is cancelled), so the input keeps it and the keyboard keeps working. */}
        <ul class="cfg-results" id={`${id}-list`} role="listbox" aria-label={t("search.label")} onMouseDown={(event) => event.preventDefault()}>
          <Show when={results().length > 0} fallback={<li class="cfg-result-none" role="presentation">{t("search.none")}</li>}>
            <For each={results()}>
              {(entry, index) => (
                <li id={`${id}-${index()}`} role="option" aria-selected={index() === active()} data-active={index() === active() ? "" : undefined} onMouseEnter={() => setActive(index())} onClick={() => choose(entry)}>
                  <span class="cfg-result-title">{entry.title}</span>
                  <span class="cfg-result-where">{props.where(entry.path)}</span>
                  <span class="cfg-result-key cfg-mono cfg-muted">{entry.key}</span>
                  <Show when={entry.description}>
                    <span class="cfg-result-help">{entry.description.length > 110 ? `${entry.description.slice(0, 109)}…` : entry.description}</span>
                  </Show>
                </li>
              )}
            </For>
          </Show>
        </ul>
      </Show>
      <span class="cfg-visually-hidden" role="status" aria-live="polite">
        {shown() ? props.ctx.plural("search.count", results().length) : ""}
      </span>
    </div>
  )
}

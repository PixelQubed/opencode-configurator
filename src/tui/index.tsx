/** @jsxImportSource @opentui/solid */
import { RGBA } from "@opentui/core"
import { fit, tabWindow, text } from "./tabs"
import { Plugin } from "@opencode/plugin/tui"
import { useKeyboard, useTerminalDimensions } from "@opentui/solid"
import { createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js"
import { directory, type Action, type Field, type Section, type SettingsPage, type Value } from "./settings"
import { claimSettings } from "./command"
import { openCodePage } from "./opencode"

type Item = { page: SettingsPage; section: Section; fields: readonly Field[] }
const show = (v?: Value) => typeof v === "boolean" ? v ? "On" : "Off" : String(v ?? "")
const format = (f: Field, v = f.value ?? f.default) => f.options?.find(o => o.value === v)?.label ?? show(v)
const range = (i: number, size: number, n: number) => Math.max(0, Math.min(i - Math.floor(size / 2), n - size))

function collect(pages: SettingsPage[], search: string): Item[] {
  const query = search.toLowerCase().trim().split(/\s+/)
  return pages.flatMap(page => {
    try {
      return page.sections().flatMap(section => {
        const fields = section.fields.filter(f => {
          const terms = [page.title, section.title, f.title, f.help, f.id].join(" ").toLowerCase()
          return query.every(q => terms.includes(q))
        })
        return fields.length ? [{ page, section, fields }] : []
      })
    } catch { return [] } // A faulty optional page cannot take down navigation.
  })
}

interface StripProps {
  ctx: Plugin.Context
  labels: string[]
  active: number
  width: number
  choose: (i: number) => void
  locked: boolean
}

function TabStrip(props: StripProps) {
  const theme = props.ctx.theme
  const tabs = createMemo(() => tabWindow(props.labels, props.active, props.width))
  const [hover, setHover] = createSignal<number>()
  function pick(i: number) {
    if (!props.locked && i >= 0 && i < props.labels.length) props.choose(i)
  }
  return <box height={1} flexDirection="row" overflow="hidden"
    onMouseScroll={e => { pick(props.active + (e.scroll?.direction === "up" ? -1 : 1)); e.stopPropagation() }}>
    <Show when={tabs()[0]?.index}>
      <text selectable={false} fg={theme.text.muted} onMouseUp={e => { if (!e.isDragging && !e.button) pick(tabs()[0]!.index - 1) }}>{"‹ "}</text>
    </Show>
    <For each={tabs()}>{t => {
      const active = () => t.index === props.active
      return <box height={1} marginRight={1} flexShrink={0}
        backgroundColor={active() ? theme.background.raised.max : hover() === t.index ? theme.background.raised.high : undefined}
        onMouseOver={() => setHover(t.index)} onMouseOut={() => setHover(undefined)}
        onMouseUp={e => { if (!e.isDragging && !e.button) pick(t.index) }}>
        <text selectable={false} fg={active() ? theme.text.action.primary.base : theme.text.base}>
          {(active() ? "[" : " ") + t.title + (active() ? "]" : " ")}
        </text>
      </box>
    }}</For>
    <Show when={(tabs().at(-1)?.index ?? 0) + 1 < props.labels.length}>
      <text selectable={false} fg={theme.text.muted} onMouseUp={e => { if (!e.isDragging && !e.button) pick(tabs().at(-1)!.index + 1) }}>{" ›"}</text>
    </Show>
  </box>
}

function Settings(ctx: Plugin.Context, pages: () => SettingsPage[], page: string, section: string | undefined, close: () => void, native?: () => void) {
  const renderer = ctx.renderer
  const previous = renderer.currentFocusedRenderable
  const release = ctx.keymap.mode.push("configurator.settings")
  previous?.blur()
  onCleanup(() => {
    release()
    if (previous && !previous.isDestroyed && !renderer.currentFocusedRenderable) previous.focus()
  })
  const dimensions = useTerminalDimensions()
  const width = () => dimensions().width
  const [version, refresh] = createSignal(0)
  const [query, filter] = createSignal("")
  const [search, searching] = createSignal(false)
  const [target, go] = createSignal({ page, section })
  const remembered = new Map<string, string>(section ? [[page, section]] : [])
  const [position, select] = createSignal(0)
  const [busy, saving] = createSignal(false)
  const [message, report] = createSignal("")
  const [edit, setEdit] = createSignal<{ item: Item; field: Field; value: Value }>()
  const [confirm, ask] = createSignal<{ item: Item; label: string; run: Action }>()
  const items = createMemo(() => { version(); dimensions(); return collect(pages(), query()) })
  const index = createMemo(() => {
    const i = items().findIndex(t => t.page.id === target().page && (!target().section || t.section.id === target().section))
    return Math.max(0, i)
  })
  const item = () => items()[index()]
  const pageList = createMemo(() => [...new Set(items().map(t => t.page))])
  const pageIndex = () => pageList().findIndex(p => p === item()?.page)
  const sections = createMemo(() => items().filter(t => t.page === item()?.page))
  const sectionIndex = () => sections().findIndex(t => t === item())
  createEffect(() => {
    const owner = edit()?.item.page ?? confirm()?.item.page
    if (owner && !pages().includes(owner)) {
      cancel()
      select(0)
      report("The selected plugin is no longer active.")
    }
  })
  const fields = () => item()?.fields ?? []
  const current = () => Math.min(position(), Math.max(0, fields().length - 1))
  const field = () => fields()[current()]
  const tall = () => dimensions().height >= 28
  const split = () => width() >= 104 && dimensions().height >= 22
  const pad = () => width() >= 90 ? 3 : 1
  const inner = () => width() - 2 * pad()
  const side = () => split() ? Math.min(54, Math.floor(inner() / 3)) : 0
  const listWidth = () => inner() - side() - (split() ? 3 : 0)
  const rowHeight = () => tall() ? 3 : dimensions().height >= 22 ? 2 : 1
  const [bodyHeight, measure] = createSignal(1)
  const rows = () => Math.max(1, Math.floor(bodyHeight() / rowHeight()))
  const offset = () => range(current(), rows(), fields().length)
  const theme = ctx.theme
  const accent = () => theme.text.action.primary.base
  const highlight = () => theme.background.raised.max
  let alive = true
  onCleanup(() => { alive = false })
  function cancel() {
    setEdit(undefined); ask(undefined); searching(false); report("")
  }
  const locked = () => !!(busy() || edit() || confirm())
  function choose(t?: Item) {
    if (!t || locked()) return
    cancel()
    go({ page: t.page.id, section: t.section.id })
    remembered.set(t.page.id, t.section.id)
    select(0)
  }
  function changePage(index: number) {
    const p = pageList()[index]
    if (!p) return
    const matches = items().filter(t => t.page === p)
    choose(matches.find(t => t.section.id === remembered.get(p.id)) ?? matches[0])
  }
  function cycle(page: boolean, delta: number) {
    const count = page ? pageList().length : sections().length
    if (!count || locked()) return
    const next = ((page ? pageIndex() : sectionIndex()) + delta + count) % count
    if (page) changePage(next)
    else choose(sections()[next])
  }
  function reset(group: boolean) {
    const it = item()
    const action = group ? it?.section.reset : field()?.reset
    if (it && action) {
      const label = "Reset " + (group ? it.section.title : field()?.title) + "?"
      ask({ item: it, label: group && it.section.description ? label + " " + it.section.description : label, run: action })
    }
    else report("No reset available for this selection.")
  }
  async function apply(it: Item, action: Action) {
    if (busy() || !alive) return
    cancel()
    if (!pages().includes(it.page)) return report("This plugin is no longer active.")
    saving(true)
    try {
      await action()
      if (alive) report("Applied  ·  " + it.section.title)
    } catch {
      if (alive) report("Could not apply. Refresh the page and check the saved value.")
    } finally {
      saving(false); refresh(n => n + 1)
    }
  }
  function submit(it: Item, f: Field, v: Value) {
    try {
      const error = f.validate?.(v)
      if (error) return report(error)
    } catch { return report("Could not validate this value.") }
    if (!f.set) return
    const value = f.kind === "number" ? Number(v) : v
    if (f.kind === "number" && (!String(v).trim() || !Number.isFinite(value))) return report("Enter a number.")
    const run = () => f.set!(value)
    setEdit(undefined)
    if (it.page.id === "opencode") ask({ item: it, label: "Save " + f.title + " = " + format(f, value) + " in cli.json?", run })
    else void apply(it, run)
  }
  function enter(f = field()) {
    if (busy()) return
    const pending = confirm()
    if (pending) return void apply(pending.item, pending.run)
    const e = edit()
    if (e) return submit(e.item, e.field, e.value)
    if (search()) { searching(false); choose(item()); return }
    const it = item()
    if (!it || !f) return
    report("")
    if (f.run) {
      if (f.confirm) ask({ item: it, label: f.title + "?", run: f.run })
      else void apply(it, f.run)
    } else if (f.set) {
      if (f.kind === "boolean") submit(it, f, !(f.value ?? f.default))
      else setEdit({ item: it, field: f, value: f.value ?? f.default ?? "" })
    }
  }
  function move(delta: number) {
    const e = edit()
    if (e?.field.options) {
      const list = e.field.options
      const i = list.findIndex(o => o.value === e.value)
      const opt = list[(i + list.length + delta) % list.length]
      if (opt) setEdit({ ...e, value: opt.value })
    } else { select(Math.max(0, Math.min(fields().length - 1, current() + delta))); report("") }
  }
  const back = () => {
    if (busy()) return
    if (confirm() || edit() || search()) cancel()
    else if (query()) { filter(""); select(0) }
    else close()
  }
  useKeyboard(key => {
    if (!alive || busy() || key.defaultPrevented) return
    if (key.name === "escape") back()
    else if (key.ctrl || key.meta || search() || edit() && !edit()?.field.options) return
    else if (key.name === "return") enter()
    else if (confirm()) return
    else if (key.name === "down" || key.name === "up") move(key.name === "down" ? 1 : -1)
    else if (edit()) return
    else if (key.name === "n" && native) native()
    else if (key.name === "tab") cycle(true, key.shift ? -1 : 1)
    else if (key.name === "left" || key.name === "right") cycle(false, key.name === "left" ? -1 : 1)
    else if (key.name === "home" || key.name === "end") choose(sections().at(key.name === "home" ? 0 : -1))
    else if (key.sequence === "/") { filter(""); searching(true); select(0); report("") }
    else if (key.name === "r") reset(key.shift)
    else return
    key.preventDefault(); key.stopPropagation()
  })
  const summary = () => confirm()?.label ?? (search() ? "Type to filter settings across all pages" :
    edit() ? edit()!.field.title + "  ·  Enter to apply, Esc to cancel" :
    field()?.help ?? "No matches. Press / to search again.")
  function status() {
    if (busy()) return "Saving…"
    if (confirm()) return "Enter to confirm  ·  Esc to cancel"
    if (message()) return message()
    if (split()) return ""
    const f = field()
    if (f?.default !== undefined) {
      const modified = f.value !== undefined && f.value !== f.default
      return "Default  " + format(f, f.default) + (modified ? "    * Modified" : "")
    }
    return "Up / Down to move  ·  Enter to select"
  }
  const choices = () => edit()?.field.options
  const choiceIndex = () => choices()?.findIndex(o => o.value === edit()?.value) ?? 0
  const editingText = () => search() || !!edit() && !choices()
  const listRows = () => choices() ? Math.min(rows(), choices()!.length) : rows()
  const start = () => range(choiceIndex(), listRows(), choices()?.length ?? 0)
  const background = createMemo(() => {
    const [r, g, b, a] = theme.background.base.toInts()
    return a === 255 ? theme.background.base : RGBA.fromInts(r, g, b)
  })
  const valueWidth = () => Math.min(32, Math.floor(listWidth() * .42))
  function valueLabel(f: Field) {
    if (f.kind === "action") return f.confirm ? "Review  ›" : "Run  ›"
    if (f.kind === "info") return ""
    const modified = f.default !== undefined && f.value !== undefined && f.value !== f.default
    const mark = f.kind === "choice" ? "  ▾" : f.kind === "boolean" ? "" : "  …"
    return (modified ? "* " : "") + format(f) + mark
  }
  const preview = () => item()?.section.preview ?? item()?.section.description ?? ""
  const source = () => {
    const local = item()?.page.id === "opencode"
    if (inner() < 51) return local ? "Confirm to save" : "Apply on change"
    return local ? "Local cli.json  ·  Confirm to save" : "Plugin preferences  ·  Apply on change"
  }
  const resettable = () => !locked() && !search()
  const condensed = () => dimensions().height < 18
  const footerShort = () => inner() < 68
  const showHelp = () => !split() || confirm() || search() || edit() || !item()
  const [hover, setHover] = createSignal<number>()
  return <box id="configurator.settings" position="absolute" top={0} left={0} width="100%" height="100%"
    backgroundColor={background()} zIndex={3000} overflow="hidden"
    onMouseDown={e => e.stopPropagation()} onMouseUp={e => e.stopPropagation()}>
    <box backgroundColor={theme.background.raised.base} paddingLeft={pad()} paddingRight={pad()}
      paddingTop={tall() ? 1 : 0} paddingBottom={tall() ? 1 : 0}>
      <box flexDirection="row" justifyContent="space-between" height={1}>
        <text fg={accent()}>Configurator</text>
        <Show when={native && !locked() && !search() && inner() >= 36}>
          <text selectable={false} fg={theme.text.muted} onMouseUp={e => { if (!e.isDragging && !e.button) native?.() }}>N Native Settings</text>
        </Show>
        <text selectable={false} fg={theme.text.base} onMouseUp={e => { if (!e.isDragging && !e.button) back() }}>Esc Back</text>
      </box>
      <box height={1} marginTop={tall() ? 1 : 0}>
        <Show when={editingText()} fallback={
          <text selectable={false} fg={theme.text.muted}
            onMouseUp={e => { if (!locked() && !e.button && !e.isDragging) searching(true) }}>
            {fit(query() ? "Filter  " + query() : "/ Search settings", inner())}
          </text>
        }>
          <input focused={true} value={search() ? query() : show(edit()?.value)}
            placeholder={search() ? "Search all settings" : "Enter a value"}
            onInput={s => {
              if (search()) { filter(s); select(0) }
              else if (edit()) { setEdit({ ...edit()!, value: s }); report("") }
            }} onSubmit={() => enter()} />
        </Show>
      </box>
    </box>
    <box flexGrow={1} minHeight={0} overflow="hidden" paddingLeft={pad()} paddingRight={pad()}>
      <box marginTop={condensed() ? 0 : 1} gap={condensed() ? 0 : 1}>
        <TabStrip ctx={ctx} labels={pageList().map(p => p.title)} active={pageIndex()} width={inner()}
          choose={changePage} locked={locked()} />
        <TabStrip ctx={ctx} labels={sections().map(t => t.section.title)} active={sectionIndex()} width={inner()}
          choose={i => choose(sections()[i])} locked={locked()} />
      </box>
      <box flexDirection="row" justifyContent="space-between" height={1} marginTop={condensed() ? 0 : 1}>
        <text fg={theme.text.muted}>{fit(choices() ? "Choose " + edit()!.field.title : item() ? source() : "No Matching Settings", inner() - 11)}</text>
        <text fg={theme.text.muted}>{choices() ? (choiceIndex() + 1) + " / " + choices()!.length :
          fields().length ? (current() + 1) + " / " + fields().length : ""}</text>
      </box>
      <box flexDirection="row" marginTop={condensed() ? 0 : 1} flexGrow={1} minHeight={0} overflow="hidden" justifyContent="space-between"
        onSizeChange={function () { measure(this.height) }}>
        <box width={listWidth()} overflow="hidden"
          onMouseScroll={e => { if (!busy() && !confirm() && !editingText()) move(e.scroll?.direction === "up" ? -1 : 1); e.stopPropagation() }}>
          <Show when={choices()} fallback={
            <For each={fields().slice(offset(), offset() + rows())}>{(f, i) => {
              const active = () => offset() + i() === current()
              return <box height={rowHeight()} paddingBottom={rowHeight() === 3 ? 1 : 0}>
                <box height={rowHeight() === 3 ? 2 : 1} paddingLeft={1} paddingRight={1}
                  backgroundColor={active() ? highlight() : hover() === i() ? theme.background.raised.high : undefined}
                  onMouseOver={() => setHover(i())} onMouseOut={() => setHover(undefined)}
                  onMouseUp={e => {
                    if (locked() || e.isDragging || e.button !== 0) return
                    searching(false); select(offset() + i()); enter(f)
                  }}>
                  <box flexDirection="row" height={1} justifyContent="space-between">
                    <text selectable={false} fg={active() ? accent() : theme.text.base}>
                      {fit((active() ? "› " : "  ") + f.title, listWidth() - valueWidth() - 3)}
                    </text>
                    <text selectable={false} fg={active() ? accent() : theme.text.base}>{fit(valueLabel(f), valueWidth())}</text>
                  </box>
                  <Show when={rowHeight() === 3}>
                    <text selectable={false} fg={theme.text.muted}>{fit("  " + f.help.split(". ")[0]!.replace(/\.$/, ""), listWidth() - 2)}</text>
                  </Show>
                </box>
              </box>
            }}</For>
          }>
            <For each={choices()?.slice(start(), start() + listRows())}>{o =>
              <box height={rowHeight()} onMouseUp={e => {
                const current = edit()
                if (!e.button && !e.isDragging && current) submit(current.item, current.field, o.value)
              }}>
                <text selectable={false} fg={edit()?.value === o.value ? accent() : theme.text.base}
                  bg={edit()?.value === o.value ? highlight() : undefined}>
                  {fit((edit()?.value === o.value ? " › " : "   ") + o.label, listWidth())}
                </text>
              </box>
            }</For>
          </Show>
        </box>
        <Show when={split() && item()}>
          <box backgroundColor={theme.background.raised.base} width={side()} paddingLeft={2} paddingRight={2}
            paddingTop={1} gap={1} overflow="hidden">
            <text fg={accent()}>{fit(field()?.title ?? "", side() - 4)}</text>
            <text fg={theme.text.base} wrapMode="word">{text(field()?.help ?? "")}</text>
            <Show when={field()?.default !== undefined}>
              <box>
                <text fg={theme.text.base}>{fit("Current   " + format(field()!), side() - 4)}</text>
                <text fg={theme.text.muted}>{fit("Default   " + format(field()!, field()!.default), side() - 4)}</text>
              </box>
            </Show>
            <Show when={preview()}>
              <text fg={accent()} wrapMode="word">{text(preview())}</text>
            </Show>
          </box>
        </Show>
      </box>
    </box>
    <box flexShrink={0} paddingLeft={pad()} paddingRight={pad()} paddingTop={tall() ? 1 : 0}>
      <Show when={!split()}>
        <text height={1} fg={accent()}>{fit(preview(), inner())}</text>
      </Show>
      <Show when={showHelp()}>
        <text height={2} wrapMode="word" fg={theme.text.base}>{text(summary())}</text>
      </Show>
      <text height={1} fg={message() ? accent() : theme.text.muted}>{fit(status(), inner())}</text>
    </box>
    <box flexDirection="row" height={1} paddingLeft={pad()} paddingRight={pad()}
      backgroundColor={theme.background.raised.high} justifyContent="space-between">
      <text fg={accent()} onMouseUp={e => { if (!e.isDragging && !e.button) enter() }}>{confirm() ? "Enter Confirm" : edit() ? "Enter Apply" : search() ? "Enter Results" : "Enter Select"}</text>
      <Show when={resettable()}>
        <Show when={pageList().length > 1 && inner() >= 32}>
          <text selectable={false} onMouseUp={e => { if (!e.isDragging && !e.button) cycle(true, 1) }}>{footerShort() ? "Tab" : "Tab Page"}</text>
        </Show>
        <Show when={sections().length > 1 && inner() >= 34}>
          <text selectable={false} onMouseUp={e => { if (!e.isDragging && !e.button) cycle(false, 1) }}>{footerShort() ? "← →" : "← → Sections"}</text>
        </Show>
        <Show when={inner() >= 52}>
          <text selectable={false} onMouseUp={e => { if (!e.isDragging && !e.button) reset(false) }}>R Reset</text>
          <text selectable={false} onMouseUp={e => { if (!e.isDragging && !e.button) reset(true) }}>Shift+R Reset Group</text>
        </Show>
      </Show>
    </box>
  </box>
}

export default Plugin.define({
  id: "configurator",
  setup(ctx) {
    const registry = directory(ctx.renderer)
    const [generation, change] = createSignal(0)
    const local = openCodePage(ctx, () => change(n => n + 1))
    let active = true
    const [shown, showPage] = createSignal<{ page: string; section?: string }>()
    const close = () => { showPage(undefined) }
    const forward = claimSettings(ctx.keymap, () => { open() })
    const native = forward && (() => {
      if (!active) return
      close()
      forward()
    })
    // Keep the underlying route and its prompt mounted for drafts and Home width measurement.
    const remove = ctx.ui.slot({ append: "app", render() {
      return <Show when={shown()} keyed>{target => Settings(ctx, pages, target.page, target.section, close, native)}</Show>
    } })
    function pages() {
      generation()
      return [local, ...Array.from(registry?.pages.values() ?? []).filter(p => p && p.id !== local.id && typeof p.title === "string" && typeof p.sections === "function")
        .sort((a, b) => String(a.title).localeCompare(String(b.title)))]
    }
    function open(page: SettingsPage = local, section?: string) {
      if (!active || !pages().includes(page)) return false
      if (page === local) void local.refresh?.()
      showPage({ page: page.id, section })
      return true
    }
    const host = { open, changed() { change(n => n + 1) } }
    ctx.keymap.layer(() => ({ mode: "global", commands: [{
      id: "configurator.open", title: "Configurator", group: "Settings", palette: true,
      description: "Search OpenCode and plugin settings", slash: { name: "configurator" },
      run: () => { open() },
    }, ...(native ? [{
      id: "configurator.native", title: "Native Settings", group: "Settings",
      description: "Open the original OpenCode settings", slash: { name: "native-settings" }, run: native,
    }] : [])] }))
    if (registry) registry.host = host
    return () => {
      active = false
      if (registry?.host === host) delete registry.host
      close()
      remove()
    }
  },
})

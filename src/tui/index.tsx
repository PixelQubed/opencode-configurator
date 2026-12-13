/** @jsxImportSource @opentui/solid */
import { Plugin } from "@opencode/plugin/tui"
import { useKeyboard, useTerminalDimensions } from "@opentui/solid"
import { createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js"
import { directory, type Action, type Field, type Section, type SettingsPage, type Value } from "./settings"
import { openCodePage } from "./opencode"

type Item = { page: SettingsPage; section: Section; fields: readonly Field[] }
const text = (s: string) => Bun.stripANSI(s).replace(/[\p{Cc}\p{Bidi_Control}]/gu, " ")
const show = (v?: Value) => typeof v === "boolean" ? v ? "On" : "Off" : String(v ?? "")
function fit(label: string, width: number) {
  const clean = text(label)
  if (Bun.stringWidth(clean) <= width) return clean
  let result = ""
  for (const part of new Intl.Segmenter().segment(clean)) {
    if (Bun.stringWidth(result + part.segment) >= width) break
    result += part.segment
  }
  return result + "…"
}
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

function Settings(ctx: Plugin.Context, pages: () => SettingsPage[], page: string, section?: string) {
  const dimensions = useTerminalDimensions()
  const [width, setWidth] = createSignal(80)
  const [version, refresh] = createSignal(0)
  const [query, filter] = createSignal("")
  const [search, searching] = createSignal(false)
  const [target, go] = createSignal({ page, section })
  const [sidebar, nav] = createSignal(!section)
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
  createEffect(() => {
    const owner = edit()?.item.page ?? confirm()?.item.page
    if (owner && !pages().includes(owner)) {
      cancel()
      nav(true)
      report("The selected plugin is no longer active.")
    }
  })
  const fields = () => item()?.fields ?? []
  const current = () => Math.min(position(), Math.max(0, fields().length - 1))
  const field = () => fields()[current()]
  const compact = () => width() < 70
  const rows = () => Math.max(2, Math.min(17, dimensions().height - 13))
  const left = () => compact() ? 0 : Math.min(38, Math.floor(width() * .36))
  const right = () => Math.max(10, width() - left() - 4)
  const start = () => range(index(), rows(), items().length)
  const offset = () => range(current(), rows(), fields().length)
  const theme = ctx.theme
  const accent = () => theme.text.action.primary.base
  const highlight = () => theme.background.raised.max
  let alive = true
  onCleanup(() => { alive = false })
  function cancel() {
    setEdit(undefined); ask(undefined); searching(false); report("")
  }
  function choose(i: number, focus: boolean) {
    const t = items()[i]
    if (!t || busy()) return
    cancel()
    go({ page: t.page.id, section: t.section.id })
    nav(!focus); select(0)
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
    if (search()) { searching(false); nav(false); return }
    const it = item()
    if (!it || !f) return
    if (sidebar()) { nav(false); return }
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
    } else if (sidebar()) choose(Math.max(0, Math.min(items().length - 1, index() + delta)), false)
    else { select(Math.max(0, Math.min(fields().length - 1, current() + delta))); report("") }
  }
  const back = () => {
    if (busy()) return
    if (confirm() || edit() || search()) cancel()
    else if (query()) { filter(""); select(0) }
    else ctx.ui.dialog.clear()
  }
  ctx.keymap.layer(() => ({ mode: "modal", priority: 1000, commands: [{ title: "Back", bind: "escape", run: back }] }))
  useKeyboard(key => {
    if (key.ctrl || key.meta || key.defaultPrevented || key.name === "escape" || busy()) return
    if (search() || edit() && !edit()?.field.options) return
    if (key.name === "return") enter()
    else if (confirm()) return
    else if (key.name === "down" || key.name === "up") move(key.name === "down" ? 1 : -1)
    else if (edit()) return
    else if (key.name === "tab" || key.name === "left" || key.name === "right") nav(key.name === "tab" ? !sidebar() : key.name === "left")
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
    const f = field()
    if (f?.default !== undefined) {
      const modified = f.value !== undefined && f.value !== f.default
      return "Default  " + format(f, f.default) + (modified ? "    * Modified" : "")
    }
    return "Up / Down to move  ·  Tab to switch panes  ·  / to search"
  }
  const choices = () => edit()?.field.options
  const choiceIndex = () => choices()?.findIndex(o => o.value === edit()?.value) ?? 0
  const editingText = () => search() || !!edit() && !choices()
  const listRows = () => choices() ? Math.min(rows(), choices()!.length) : rows()
  return <box paddingLeft={1} paddingRight={1} paddingBottom={1} onSizeChange={function () { setWidth(this.width) }}>
    <box flexDirection="row" justifyContent="space-between">
      <text fg={accent()}>Configurator  /  {item()?.page.title ?? "Settings"}</text>
      <text onMouseUp={back} fg={theme.text.muted}>Esc Back</text>
    </box>
    <Show when={editingText()} fallback={
      <text fg={theme.text.muted} onMouseUp={() => { if (!edit() && !confirm()) searching(true) }}>
        {fit(query() ? "Filter  " + query() : "/ Search settings", width() - 3)}
      </text>
    }>
      <input focused={true} value={search() ? query() : show(edit()?.value)}
        placeholder={search() ? "Search settings" : "Enter a value"}
        onInput={s => {
          if (search()) { filter(s); select(0) }
          else if (edit()) { setEdit({ ...edit()!, value: s }); report("") }
        }} onSubmit={() => enter()} />
    </Show>
    <box flexDirection="row" marginTop={1}>
      <Show when={!compact() || sidebar() && !choices()}>
        <box width={compact() ? "100%" : left()} height={rows() + 1} flexShrink={0}>
          <text fg={sidebar() ? accent() : theme.text.muted}>Sections  {items().length ? index() + 1 : 0}/{items().length}</text>
          <For each={items().slice(start(), start() + rows())}>{(t, i) =>
            <box height={1} backgroundColor={start() + i() === index() ? highlight() : undefined}
              onMouseUp={e => { if (!e.isDragging && e.button === 0) choose(start() + i(), true) }}>
              <text selectable={false} fg={start() + i() === index() ? accent() : theme.text.base}>
                {fit((start() + i() === index() ? "> " : "  ") + t.page.title + " · " + t.section.title, (compact() ? width() : left()) - 2)}
              </text>
            </box>
          }</For>
        </box>
      </Show>
      <Show when={!compact() || !sidebar() || choices()}>
        <box flexGrow={1} minWidth={0} height={rows() + 1} paddingLeft={compact() ? 0 : 1}>
          <text fg={sidebar() ? theme.text.muted : accent()}>{fit((item()?.section.title ?? "Settings") + (choices() ? "  /  " + edit()?.field.title : ""), right())}</text>
          <Show when={choices()} fallback={
            <For each={fields().slice(offset(), offset() + rows())}>{(f, i) =>
              <box height={1} flexDirection="row" justifyContent="space-between"
                backgroundColor={offset() + i() === current() ? highlight() : undefined}
                onMouseUp={e => {
                  if (busy() || edit() || confirm() || e.isDragging || e.button !== 0) return
                  searching(false); nav(false); select(offset() + i()); enter(f)
                }}>
                <text selectable={false} fg={offset() + i() === current() ? accent() : theme.text.base}>
                  {fit((offset() + i() === current() ? "> " : "  ") + f.title, right() - Math.min(24, Math.floor(right() * .4)))}
                </text>
                <text selectable={false} fg={theme.text.base}>{fit((f.default !== undefined && f.value !== undefined && f.value !== f.default ? "* " : "") + format(f), Math.min(24, Math.floor(right() * .4)))}</text>
              </box>
            }</For>
          }>
            <For each={choices()?.slice(range(choiceIndex(), listRows(), choices()!.length), range(choiceIndex(), listRows(), choices()!.length) + listRows())}>{o =>
              <text selectable={false} fg={edit()?.value === o.value ? accent() : theme.text.base}
                onMouseUp={e => { if (e.button === 0 && !e.isDragging && edit()) submit(edit()!.item, edit()!.field, o.value) }}>
                {fit((edit()?.value === o.value ? "> " : "  ") + o.label, right())}
              </text>
            }</For>
          </Show>
        </box>
      </Show>
    </box>
    <text fg={accent()}>{fit(item()?.section.preview ?? item()?.section.description ?? "", width() - 3)}</text>
    <text height={2} wrapMode="word" fg={theme.text.base}>{text(summary())}</text>
    <text fg={theme.text.muted}>{fit(status(), width() - 3)}</text>
    <box flexDirection="row" justifyContent="space-between">
      <text fg={accent()} onMouseUp={() => enter()}>{confirm() ? "Enter Confirm" : "Enter Select"}</text>
      <text onMouseUp={() => { if (!edit() && !confirm() && !busy()) nav(!sidebar()) }}>Tab Sections</text>
      <Show when={width() >= 55 && !edit() && !confirm()}>
        <text onMouseUp={() => reset(false)}>R Reset</text>
        <text onMouseUp={() => reset(true)}>Shift+R Reset Group</text>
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
    let showing = false
    function pages() {
      generation()
      return [local, ...Array.from(registry?.pages.values() ?? []).filter(p => p && p.id !== local.id && typeof p.title === "string" && typeof p.sections === "function")
        .sort((a, b) => String(a.title).localeCompare(String(b.title)))]
    }
    function open(page = local, section?: string) {
      if (!active || !pages().includes(page)) return false
      ctx.ui.dialog.show(() => Settings(ctx, pages, page.id, section), () => { showing = false })
      ctx.ui.dialog.set({ size: "xlarge", centered: true })
      showing = true
      return true
    }
    const host = { open, changed() { change(n => n + 1) } }
    ctx.keymap.layer(() => ({ mode: "global", commands: [{
      id: "configurator.open", title: "Configurator", group: "Settings", palette: true,
      description: "Search OpenCode and plugin settings", slash: { name: "configurator" },
      run: () => { open() },
    }] }))
    if (registry) registry.host = host
    return () => {
      active = false
      if (registry?.host === host) delete registry.host
      if (showing) ctx.ui.dialog.clear()
    }
  },
})

/** @jsxImportSource @opentui/solid */
import { RGBA, type BoxRenderable } from "@opentui/core"
import { fit, tabWindow, text } from "./tabs"
import { Plugin } from "@opencode/plugin/tui"
import { useKeyboard, useTerminalDimensions } from "@opentui/solid"
import { createEffect, createMemo, createSignal, ErrorBoundary, For, onCleanup, Show } from "solid-js"
import { directory, type Action, type Field, type Section, type SettingsPage, type Value } from "./settings"
import { pickValue } from "./controls"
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

function Settings(ctx: Plugin.Context, pages: () => SettingsPage[], page: string, section: string | undefined, close: () => void,
  refreshLocal: () => Promise<void> | undefined, native?: () => void) {
  const renderer = ctx.renderer
  let surface: BoxRenderable | undefined
  const previous = renderer.currentFocusedRenderable
  const release = ctx.keymap.mode.push("configurator.settings")
  previous?.blur()
  onCleanup(() => {
    release()
    if (surface && !surface.isDestroyed) surface.blur()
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
  const [selecting, own] = createSignal<SettingsPage>()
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
  const themePicker = (f: Field) => item()?.page.id === "opencode" && f.id === "theme.name" &&
    ctx.keymap.commands().some(command => command.id === "theme.switch")
  const accent = () => theme.text.action.primary.base
  const highlight = () => theme.background.raised.max
  let alive = true
  onCleanup(() => { alive = false })
  // The host owns installed theme discovery, preview, cancellation and persistence.
  // Its dialog temporarily takes the keyboard above our still-mounted settings page.
  const inDialog = () => ctx.keymap.mode.current() === "modal"
  let pickingTheme = false
  let readback: ReturnType<typeof setTimeout> | undefined
  onCleanup(() => clearTimeout(readback))
  createEffect(() => {
    const owner = selecting()
    if (owner && !pages().includes(owner)) {
      own(undefined)
      if (inDialog()) ctx.ui.dialog.clear()
      select(0)
      report("The selected plugin is no longer active.")
    }
  })
  createEffect(() => {
    if (inDialog()) return
    if (surface && !surface.isDestroyed && !search()) surface.focus()
    if (!pickingTheme) return
    pickingTheme = false
    // The host starts an asynchronous write on selection (and on Escape).
    // Re-read before accepting another edit against the previous snapshot.
    saving(true)
    readback = setTimeout(async () => {
      try { await refreshLocal() }
      finally { if (alive) saving(false) }
    }, 100)
  })
  const locked = () => busy() || !!selecting() || inDialog()
  function choose(t?: Item) {
    if (!t || locked()) return
    searching(false); report("")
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
  function fromPreview(id: string) {
    const page = item()?.page
    if (!page || locked() || !collect([page], "").some(t => t.section.id === id)) return
    filter("")
    choose(items().find(t => t.page === page && t.section.id === id))
  }
  function cycle(page: boolean, delta: number) {
    const count = page ? pageList().length : sections().length
    if (!count || locked()) return
    const next = ((page ? pageIndex() : sectionIndex()) + delta + count) % count
    if (page) changePage(next)
    else choose(sections()[next])
  }
  function reset(group: boolean) {
    if (locked()) return
    const it = item()
    const action = group ? it?.section.reset : field()?.reset
    if (!it || !action) return report("No reset available for this selection.")
    if (!group) return void apply(it, action)
    void confirmed(it, "Reset " + it.section.title + "?", it.section.description ??
      "Restore defaults for the entire section, including any filtered settings.", action)
  }
  async function confirmed(it: Item, title: string, message: string, action: Action) {
    own(it.page)
    try {
      const ok = await ctx.ui.dialog.confirm({ title: text(title), message: text(message) })
      if (ok && alive && selecting() === it.page) await apply(it, action)
    } catch { if (alive) report("Could not open confirmation.") }
    finally { own(undefined) }
  }
  async function apply(it: Item, action: Action) {
    if (busy() || !alive) return
    report("")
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
  async function change(it: Item, f: Field) {
    const active = () => alive && selecting() === it.page && pages().includes(it.page)
    own(it.page)
    try {
      const value = await pickValue(ctx.ui.dialog, f, active)
      if (value === undefined || !active() || !f.set) return
      if (f.kind === "choice" || f.kind === "boolean") {
        const error = f.validate?.(value)
        if (error) return report(error)
      }
      await apply(it, () => f.set!(value))
    } catch { if (alive) report("Could not edit this setting.") }
    finally { own(undefined) }
  }
  function enter(f = field()) {
    if (locked()) return
    if (search()) { choose(item()); searching(false); return }
    const it = item()
    if (!it || !f) return
    report("")
    if (f.run) {
      if (f.confirm) void confirmed(it, f.title + "?", f.help, f.run)
      else void apply(it, f.run)
    } else if (f.set) {
      if (!themePicker(f)) return void change(it, f)
      pickingTheme = true
      try { ctx.keymap.dispatch("theme.switch") }
      catch {
        pickingTheme = false
        void change(it, f)
      }
    }
  }
  function move(delta: number) {
    select(Math.max(0, Math.min(fields().length - 1, current() + delta)))
    report("")
  }
  const back = () => {
    if (locked()) return
    if (search()) searching(false)
    else if (query()) { filter(""); select(0) }
    else close()
  }
  useKeyboard(key => {
    if (!alive || locked() || key.defaultPrevented) return
    if (key.name === "escape") back()
    else if (key.ctrl || key.meta || search()) return
    else if (key.name === "return") enter()
    else if (key.name === "down" || key.name === "up") move(key.name === "down" ? 1 : -1)
    else if (key.name === "n" && native) native()
    else if (key.name === "tab") cycle(true, key.shift ? -1 : 1)
    else if (key.name === "left" || key.name === "right") cycle(false, key.name === "left" ? -1 : 1)
    else if (key.name === "home" || key.name === "end") choose(sections().at(key.name === "home" ? 0 : -1))
    else if (key.sequence === "/") { filter(""); searching(true); select(0); report("") }
    else if (key.name === "r") reset(key.shift)
    else return
    key.preventDefault(); key.stopPropagation()
  })
  const summary = () => search() ? "Type to filter settings across all pages" :
    field()?.help ?? "No matches. Press / to search again."
  function status() {
    if (busy()) return "Saving…"
    if (message()) return message()
    if (split()) return ""
    const f = field()
    if (f?.default !== undefined) {
      const modified = f.value !== undefined && f.value !== f.default
      return "Default  " + format(f, f.default) + (modified ? "    * Modified" : "")
    }
    return "Up / Down to move  ·  Enter to select"
  }
  const background = createMemo(() => {
    const [r, g, b, a] = theme.background.base.toInts()
    return a === 255 ? theme.background.base : RGBA.fromInts(r, g, b)
  })
  const valueWidth = () => Math.min(32, Math.floor(listWidth() * .42))
  function valueLabel(f: Field) {
    if (f.kind === "action") return f.confirm ? "Review  ›" : "Run  ›"
    if (f.kind === "info") return ""
    const modified = f.default !== undefined && f.value !== undefined && f.value !== f.default
    const mark = f.kind === "choice" || themePicker(f) ? "  ▾" : f.kind === "boolean" ? "" : "  …"
    return (modified ? "* " : "") + format(f) + mark
  }
  const preview = () => item()?.section.preview ?? item()?.section.description ?? ""
  const source = () => {
    const local = item()?.page.id === "opencode"
    if (inner() < 51) return local ? "Saved on change" : "Apply on change"
    return local ? "Local cli.json  ·  Saved on change" : "Plugin preferences  ·  Apply on change"
  }
  const resettable = () => !search() && !inDialog()
  const condensed = () => dimensions().height < 18
  const footerShort = () => inner() < 68
  const showHelp = () => !split() || search() || !item()
  const [hover, setHover] = createSignal<number>()
  return <box id="configurator.settings" ref={box => { surface = box; box.focusable = true }} position="absolute" top={0} left={0} width="100%" height="100%"
    backgroundColor={background()} zIndex={2900} overflow="hidden"
    onMouseDown={e => e.stopPropagation()} onMouseUp={e => e.stopPropagation()}>
    <box backgroundColor={theme.background.raised.base} paddingLeft={pad()} paddingRight={pad()}
      paddingTop={tall() ? 1 : 0} paddingBottom={tall() ? 1 : 0}>
      <box flexDirection="row" justifyContent="space-between" height={1}>
        <text fg={accent()}>Configurator</text>
        <Show when={native && !search() && inner() >= 36}>
          <text selectable={false} fg={theme.text.muted} onMouseUp={e => { if (!locked() && !e.isDragging && !e.button) native?.() }}>N Native Settings</text>
        </Show>
        <text selectable={false} fg={theme.text.base} onMouseUp={e => { if (!e.isDragging && !e.button) back() }}>Esc Back</text>
      </box>
      <box height={1} marginTop={tall() ? 1 : 0}>
        <Show when={search()} fallback={
          <text selectable={false} fg={theme.text.muted}
            onMouseUp={e => { if (!locked() && !e.button && !e.isDragging) searching(true) }}>
            {fit(query() ? "Filter  " + query() : "/ Search settings", inner())}
          </text>
        }>
          <input focused={true} value={query()} placeholder="Search all settings"
            onInput={s => { filter(s); select(0) }} onSubmit={() => enter()} />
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
        <text fg={theme.text.muted}>{fit(item() ? source() : "No Matching Settings", inner() - 11)}</text>
        <text fg={theme.text.muted}>{fields().length ? (current() + 1) + " / " + fields().length : ""}</text>
      </box>
      <box flexDirection="row" marginTop={condensed() ? 0 : 1} flexGrow={1} minHeight={0} overflow="hidden" justifyContent="space-between"
        onSizeChange={function () { measure(this.height) }}>
        <box width={listWidth()} overflow="hidden"
          onMouseScroll={e => { if (!locked() && !search()) move(e.scroll?.direction === "up" ? -1 : 1); e.stopPropagation() }}>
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
    <Show when={item()?.page.renderPreview} keyed>{render =>
      <box flexShrink={0} width="100%">
        <Show when={!condensed()}>
          <box height={1} paddingLeft={pad()} flexDirection="row" gap={2}>
            <text fg={accent()}>Live Preview</text>
            <Show when={inner() >= 49}>
              <text fg={theme.text.muted}>Click a widget to edit its settings</text>
            </Show>
          </box>
        </Show>
        <box width="100%" height={1} overflow="hidden">
          <ErrorBoundary fallback={<text fg={theme.text.muted}>Preview unavailable</text>}>
            {render(fromPreview)}
          </ErrorBoundary>
        </box>
      </box>
    }</Show>
    <box flexDirection="row" height={1} paddingLeft={pad()} paddingRight={pad()}
      backgroundColor={theme.background.raised.high} justifyContent="space-between">
      <text fg={accent()} onMouseUp={e => { if (!e.isDragging && !e.button) enter() }}>{search() ? "Enter Results" : "Enter Select"}</text>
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
      return <Show when={shown()} keyed>{target => Settings(ctx, pages, target.page, target.section, close, () => local.refresh?.(), native)}</Show>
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

# Interoperability with other plugins

Each plugin stays independently useful: the Configurator needs none of the others, and none needs it. This note
records what was investigated, what the page does to stay out of their way, and what an integration would need.

## What the page does

- Every class is prefixed `cfg-`; the stylesheet has no element, `:root` or `body` selectors. The jump anchors
  (`data-cfg-path`, `data-cfg-flash`) are namespaced and looked up only inside `.cfg-page`.
- Layout follows the page's own width (a container query on `.cfg-page`), not the window's, so a settings sidebar or a
  wide-window plugin that changes the page's width does not break it. No width is fixed in pixels except small
  control limits (an input's maximum, a result list's).
- Its only animations are a short highlight and a disclosure arrow; both stop under `prefers-reduced-motion`.
- Colours come from the app's own `--v2-*` theme tokens with fallbacks, so both themes follow.

## Wide Mode

Checked on 7 December 2026 with Wide Mode 1.0.2, loaded from its checkout (`main`, `3253b1c`, unmodified) into the
Configurator's isolated profile next to this plugin, in the real OpenCode Desktop 2.4.5 on Windows 11. Wide Mode was
removed from the profile afterwards and its setting returned to the default.

| Case | Window (CSS px) | Result |
| --- | --- | --- |
| Wide Mode on, default settings | about 3030 | The Configuration page keeps the app's 728 px column: it does not carry `data-wide-mode`, and Wide Mode widens only pages that opt in. Wide Mode's own page widens beside it. Nothing changes in the Configurator |
| **Which plugin pages: All plugin pages** | about 3030 | The column widens to about 2090 px. Rows stretch with the control at the row's end; the toolbar, tabs, pending bar, catalogue table, permission rule grid, effective rules list and request tester follow the width with no overlap or sideways scrolling. This check showed description lines of about 200 characters, so descriptions now stop at 110 characters a line; that cap was checked in the harness at a 2000 px page, not again in Desktop |
| Wide Mode on, narrow window | about 920 | Below Wide Mode's 1024 px threshold: the page is as without Wide Mode |

The page is ready to opt in: it has no `max-width` of its own, lays out by container queries on its own width, and
puts its table in a block that can scroll. Opting in is one attribute on the page's root, and would widen the page
for owners who have Wide Mode with its default settings. It is not done, because it changes how the page looks for
those owners; it is a decision for the owner.

## Not verified

The page has not been seen next to other plugins that restyle Settings (an animation or status-bar plugin, for
example). A plugin that animates every element or changes global spacing could affect it.

## Extension Manager (read-only findings)

- It lists, installs, updates, enables and removes plugins and shows each one's status, and offers a settings form for
  a plugin's inline options (an item of the `plugins` list) or its own settings file.
- The Configurator edits the same `plugins` list through the generic list form, and keeps comments, unknown settings
  and credentials. Both write the file; the Configurator refuses a save if the file changed on disk meanwhile.
- The SDK offers no way to open another plugin's page: `ctx.layout.settings(page)` takes a page the plugin itself
  contributed or a host page tab, and `ctx.router` is read-only. A "Manage in Extension Manager" button is therefore
  not possible without a host change or an agreed protocol.

## Options for an integration (not built)

| Option | Needs | Note |
| --- | --- | --- |
| A text hint next to the Plugins setting when the manager is in the plugin list | Nothing from the manager | Name-based, so only a hint; low value |
| One shared description of a plugin's options (descriptors) read by both plugins | A shared package both depend on | Reported as a possible shared-infrastructure improvement rather than implemented here |
| Opening the manager from the Configurator and back | An SDK change or a documented cross-plugin protocol | Not available today |

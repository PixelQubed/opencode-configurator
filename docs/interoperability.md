# Interoperability with other plugins

Each plugin stays independently useful: the Configurator needs none of the others, and none needs it. This note
records what was investigated (read-only; no other plugin's repository was changed), what the page does to stay out of
their way, and what an integration would need.

## What the page does

- Every class is prefixed `cfg-`; the stylesheet has no element, `:root` or `body` selectors. The jump anchors
  (`data-cfg-path`, `data-cfg-flash`) are namespaced and looked up only inside `.cfg-page`.
- Layout follows the page's own width (a container query on `.cfg-page`), not the window's, so a settings sidebar or a
  wide-window plugin that changes the page's width does not break it. No width is fixed in pixels except small
  control limits (an input's maximum, a result list's).
- Its only animations are a short highlight and a disclosure arrow; both stop under `prefers-reduced-motion`.
- Colours come from the app's own `--v2-*` theme tokens with fallbacks, so both themes follow.

## Not verified

Wide Mode, Animate Everything and Status Bar were not installed in the isolated profile, so the page has not been seen
with any of them. A plugin that animates every element or changes global spacing could affect it. This needs a run in
the isolated Desktop with each plugin enabled, which needs the screen.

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

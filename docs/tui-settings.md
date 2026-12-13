# OpenCode TUI settings contributions v1

The [terminal entry](../src/tui/index.tsx) renders a full-screen OpenTUI layer in the application slot.
Each registered page gets a tab. Each of its sections gets a second-level tab. Use short, distinct titles
and stable IDs. A link with a section ID opens that tab directly. The original route stays mounted during
editing, preserving drafts and live Home width measurement. The host owns keyboard focus until Escape
or disposal. Each contributor keeps its own command, validation, save operation, storage and standalone UI.

Desktop registers its own GUI settings page. Its window, Electron IPC, service configuration schema
and rendering components have a different lifetime and trust boundary. The TUI reuses the guarded file
operations, JSONC edits and schema validator for a small, version-checked set of **local** CLI settings.
It never uses the attached server's directory to select a configuration file. Desktop and the server
load independently. No settings bridge is needed between clients for a local presentation choice.

## Settings command

[Command registration](../src/tui/command.ts) checks for OpenCode's `opencode.settings` and its
`settings` slash name together. A higher-priority global keymap layer reuses that ID and the original
palette metadata. The host keeps its bindings. Opening Native Settings closes the overlay and briefly
excludes the layer for synchronous dispatch to the underlying command. Disposing the plugin removes
the layer. If the host has no matching command, `/configurator` still works. Selecting individual built-in
setting results in the host palette can still open OpenCode's own editor.

## Native controls

Keep the settings page mounted under host dialogs. When available, `theme.switch` opens OpenCode’s
theme list. OpenCode owns the installed names, preview and write. The editor reads the profile again
on return. Esc restores the previous theme through the host, which can leave an explicit default in
the file. A host without the command uses the validated name prompt.

[Field controls](../src/tui/controls.ts) use `ctx.ui.dialog.select` for choices and
`ctx.ui.dialog.prompt` for text and numbers. Invalid input reopens the prompt with the attempted
value and the contributor’s validation message. Keep the settings search dedicated to filtering.
Discard a pending answer when its contributor unloads.

## Live page previews

A page can implement `renderPreview(selectSection)` to return one full-width OpenTUI row above
the editor shortcuts. The optional v1 hook receives a function taking a section ID on that page.
Selecting a section clears the search and focuses its first field. Keep the same actions accessible
through the section tabs. Older hosts ignore the hook.

The preview stays mounted across section changes. Use the contributor's reactive preferences,
measure the row on resize and release view resources on unmount. Status Bar uses the footer's
renderer, session and clock. It opens the selected widget's settings on mouse release.

## Discovery and lifetime

This optional convention works between trusted plugins on the same renderer in one JavaScript realm.
It is a local interoperability contract, separate from OpenCode's SDK. The complete
[reference implementation and structural types](../src/tui/settings.ts) have no runtime imports.
Implement this protocol directly or take a source copy under the repository licence. No npm dependency
on Configurator, PixelQubed services, a common UI library or a separate plugin is required.

1. Find or initialise `globalThis[Symbol.for("opencode.tui.settings.v1")]` as a
   `WeakMap<object, Directory>`. Use the actual `ctx.renderer` as key. A new entry is
   `{ version: 1, pages: new Map() }`. Leave an incompatible directory alone.
2. On setup, register a page by its stable, unique plugin ID. Reserve `opencode` for the host.
   The directory can exist before either the host or any other contributor. Call `host?.changed()`
   after registration, removal or an external change to non-reactive values.
3. Resolve the current `host` at command time. Call `host.open(page, optionalSectionId)` with the
   registered object. Only synchronous `true` represents an accepted request. On absence,
   incompatibility, refusal or exception, open the same section in the standalone UI. Keep the original
   command registered. A disconnected realm falls back naturally.
4. On disposal remove only the exact page instance registered by that setup. Remove a host by the
   same identity rule. The host checks page membership before applying an edit. The owner must also
   reject stale writes and clean up its subscriptions. A new process registers again from scratch.

### Example

This example uses a local copy of the reference helper. `read`, `write` and `showLocal` belong to the
plugin. They use its normal preference store in both interfaces.

```ts
const page: SettingsPage = {
  id: "example.tasks", title: "Tasks",
  sections() {
    const reset = () => write(true)
    return [{
      id: "summary", title: "Summary", reset,
      preview: read() ? "Counts visible" : "Counts hidden",
      fields: [{
        id: "counts", title: "Show Counts", kind: "boolean",
        help: "Show the number of open tasks.", value: read(), default: true,
        set(value) {
          if (typeof value !== "boolean") throw new Error("Expected a switch")
          return write(value)
        },
        reset,
      }],
    }]
  },
}
const link = contribute(ctx.renderer, page)
function openSettings() {
  if (!link.open("summary")) showLocal("summary")
}
// Register openSettings with the plugin's usual command and call link.dispose() during cleanup.
```

## Schema and behaviour

| Member | Meaning |
| --- | --- |
| Page | Stable `id`, display `title`, synchronous `sections()` returning the current ordered sections. Read cached state here. Never start requests from render. |
| Section | Unique `id`, `title`, ordered `fields`, optional `description`, text `preview` and group `reset`. The reset covers the section even when filtered. Describe any preserved state. |
| Field | Stable `id`, `title`, short `help` and `kind`. Scalars use `value` and optional `default`. Supply `set(value)` for editable values and `reset()` when available. |
| Controls | `boolean` toggles, `choice` uses labelled `options` with scalar values, `number` and `text` use native prompts. `info` is read-only. `action` calls `run()` with optional `confirm: true`. |
| Validation | `validate(value)` returns a short message or undefined. Numeric entries arrive here as raw text. The host rejects empty or non-finite numbers and converts accepted input to a number for `set`. Check bounds, types and authority again on write. |
| Saving | Owner operations return void or a promise. Resolve after saving, reject on failure. Configurator refreshes the fields and reports success or failure. Single edits and field resets apply directly. Section resets and actions with `confirm: true` use native confirmation. Escape cancels unsubmitted input. |

Use plain text and semantic controls. Keep secrets, callbacks that run during rendering, raw payloads
and JSX out of presentation data. Read existing reactive state or explicitly notify the host of changes.
Keep specialist interactions inside the owning plugin. Use a new symbol and version for incompatible
changes. Plugins are peers in the same process and this registry provides no security isolation.

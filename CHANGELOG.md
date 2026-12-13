# Changelog

## 1.1.1 — 13 December 2026

**Native TUI support is now documented alongside Desktop.** The README now shows the full-screen settings editor, plugin tabs and theme controls on Windows. The installation guide covers both interfaces and how to check the terminal command.

This documentation patch keeps the runtime from 1.1.0 unchanged.

## 1.1.0 — 13 December 2026

### Full-screen settings in the OpenCode terminal

Open `/settings` to edit OpenCode and participating plugins in one place. The new terminal editor brings Configurator to the TUI alongside its existing Desktop editor.

- Search across pages with `/`, switch tabs with Tab and move between sections with the arrow keys.
- Preview installed themes in OpenCode’s own picker. Press Enter to keep a theme or Esc to return to the previous one.
- Toggle options, enter validated values and compare them with their defaults. Press R to reset a field or Shift+R to review a section reset.
- Open Status Bar’s live preview or Wide Mode’s width controls when those plugins are active. Each plugin keeps its own preferences.
- Press N to reach OpenCode’s original settings. Desktop configuration history and rollback stay separate.

## 1.0.1 — 12 December 2026

- Preview, Save and Roll back now check that each requested change takes effect. Duplicate keys can otherwise hide an edit.
- Preserve UTF-8 byte order marks and keep inline comments with the existing item when appending to a list.
- Ignore object key order when comparing drafts and checking rollback conflicts. List order still matters.

## 1.0.0 — 7 December 2026

The first release. It needs OpenCode Desktop 2.4.5 or later.

### Explaining settings

- **Every setting has a description** in plain words. The server's OpenAPI document drops almost all of the
  descriptions in OpenCode's own schema, so the page carries them for 2.4.5, drawn from that schema, the opencode.ai
  reference and the server code (credited in THIRD_PARTY_NOTICES.md). A description the running server publishes
  always wins; a test checks that every 2.4.5 setting has one.
- **Typed fields show an example** of a typical value, beneath the description and as the field's placeholder.
- **A documentation button** beside a setting opens its section of the OpenCode documentation in the browser, only
  where that documentation covers the setting.
- **Titles in Title Case** throughout, with readable names where a key does not read well (Time Zone, Host Name,
  Allowed CORS Origins); enum values have readable labels while the file keeps the value itself.

### Editing

- A **Configuration** page in Settings, generated from the running server's own schema, with global and project
  scopes and every file the server reads for the scope (including files that do not exist yet), and `service.json`.
- Eight tabs: General, Models, Agents, Permissions, Extensions, Files, Diagnostics and History, laid out as the native
  Settings pages are, in both themes, following the page's own width.
- A compact toolbar: scope, the file being edited by name (its full path in a tooltip; copy path, show in folder and
  open file from a menu where Desktop supports them) and a **search across every tab** by readable name, raw key or
  the schema's description. Choosing a result opens its tab, scrolls to the setting, focuses it and briefly
  highlights it (a static highlight under reduced motion).
- **Provenance** on every setting: Default (the schema states a default), Not configured, Configured, Inherited,
  Overridden, Modified (changed here, unsaved), and for lists and later files Adds and Set later. Hovering a
  setting's title shows its key in the file and this state in a tooltip, and the Required and Modified tags appear
  while the row is hovered or focused. Clicking the title opens an inspection: every file in precedence order with what it contributes, the merge rule, the value in effect, the
  schema default, and Edit this file or Show in folder for the originating file. The server reports no combined
  value, so the value in effect is computed from the files and marked assumed where the rule is unconfirmed.
- **Pending changes** in one bar: how many, where they will be saved (scope and file), errors and warnings (each with
  a button to the setting), changes a later file overrides (they would not take effect), and when each applies (live,
  Desktop relaunch, service restart). Discard, Preview diff (read-only) and Review and save are separate actions.
- Objects with their own settings are closed, rounded boxes, each layer a step lighter than the one around it, with
  the same inset at every level. A text box grows with a long value instead of cutting it off.
- Drop-down lists open for every value. Desktop 2.4.5 builds a CSS selector from an option's value without escaping
  it, so a value holding a quotation mark or a backslash blanked the page; every list now passes the app plain keys.
- Works beside Wide Mode: the page keeps the app's column unless Wide Mode is told to widen every plugin page, and
  then lays out at any width with descriptions kept to a readable line length.
- **Models**: a picker whose options read "Model — Provider", with reasoning variants, and the **model catalogue** as
  a table: model, provider, context and output limits, price per million tokens, what it supports, and its status.
  Choosing a row makes that model the `model` setting; the pills under a model's name choose it with one of its
  reasoning variants. The 2.4.5 schema has no `small_model`, so none is offered.
- **Agents, providers, MCP servers and commands** as named collections: add, remove, duplicate (hidden credentials are
  not copied, and you are told), customise a name the server already knows with one click (shown as pills), and see
  what the server reports for an agent (mode, model, permission rule count). An entry's summary shows its kind (an
  agent's mode, an MCP server's type) as a tag. Opened, it shows the settings it sets and the ones that describe it
  (model, description, mode, prompt, command, address) first and folds the rest under **More settings**, with its
  name last. Long MCP argument, environment and header lists fold.
- **Permissions**: ordered rules with Allow, Ask and Deny marked and counted, shadowing hints, the joined list in
  aligned columns, a request tester, and each agent's effective list with unsaved edits in place. Reordering uses
  buttons that work from the keyboard.
- **MCP servers**: status as the running server reports it, with Connect, Reconnect and Disconnect (these change the
  server's running state and write no file).
- **Diagnostics**: parse errors, settings the server ignores and why, unknown settings, shadowed permission rules,
  unavailable models and variants, a missing default agent, an unknown shell, and plain credentials in project files.

### Saving

- A save edits only the settings you changed. Comments, formatting, settings the page does not show and credentials
  stay as written, and list items are appended, removed or replaced individually in the list's own style.
- Every save is previewed as a diff with when it applies. A save is refused when the file changed since it was read,
  does not parse, is not one the server reads for the scope, or holds values that do not validate.
- A history of saves with conflict-checked rollback. Credentials are never recorded.

### Security

- A save writes the path the server listed, never the spelling the window sent: the match ignores case, and on a
  case-sensitive file system `OPENCODE.JSON` is another file.
- The temporary file a save writes first has an unpredictable name and is created exclusively, so a link planted at
  that name cannot redirect the write.
- Documentation buttons open only fixed `https://opencode.ai/docs/` addresses, through Desktop's own call for opening
  a link in the browser; a test checks every link.
- The model catalogue copies only descriptive fields from the server's model list, so a model's settings, headers and
  request body (which can hold an API key) never reach the window.
- The OpenCode SDK packages are optional peers, so an install brings one dependency (`jsonc-parser`) and no SDK
  dependency tree. Overrides raise four build-time packages (`cross-spawn`, `glob`, `minimatch`, `tar`) past their
  advisories: `npm audit` reports none, with and without development dependencies.
- See [SECURITY.md](SECURITY.md) and the [qualification record](docs/qualification.md#security-audit-for-100).

### Packaging

- Published from a GitHub Actions workflow with npm trusted publishing and provenance: the tarball is built and
  verified on Linux, and the committed bundle must be reproduced byte for byte.
- Shared modules copied from OpenCode Extension Manager are hashed with LF line endings, so the check that they are
  unchanged holds on Linux as well as Windows.

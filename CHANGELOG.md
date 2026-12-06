# Changelog

## 1.0.0 — 6 December 2026

The first release. It needs OpenCode Desktop 2.4.5 or later.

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
  Overridden, Modified (changed here, unsaved), and for lists and later files Adds and Set later. A tag opens an
  inspection: every file in precedence order with what it contributes, the merge rule, the value in effect, the
  schema default, and Edit this file or Show in folder for the originating file. The server reports no combined
  value, so the value in effect is computed from the files and marked assumed where the rule is unconfirmed.
- **Pending changes** in one bar: how many, where they will be saved (scope and file), errors and warnings (each with
  a button to the setting), changes a later file overrides (they would not take effect), and when each applies (live,
  Desktop relaunch, service restart). Discard, Preview diff (read-only) and Review and save are separate actions.
- Objects with their own settings are closed, rounded boxes, each layer a step lighter than the one around it.
- **Models**: a picker with reasoning variants, and a catalogue of the server's models with limits, prices,
  capabilities, variants and status. A model, or a model with one of its variants, can be chosen as the `model`
  setting. The 2.4.5 schema has no `small_model`, so none is offered.
- **Agents, providers, MCP servers and commands** as named collections: add, remove, duplicate (hidden credentials are
  not copied, and you are told), customise a name the server already knows with one click, and see what the server
  reports for an agent (mode, model, permission rule count). Long MCP argument, environment and header lists fold.
- **Permissions**: ordered rules with Allow, Ask and Deny marked and counted, shadowing hints, the joined list, a
  request tester, and each agent's effective list with unsaved edits in place. Reordering uses buttons that work from
  the keyboard.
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
- The OpenCode SDK packages are optional peers, so an install brings one dependency (`jsonc-parser`) and no SDK
  dependency tree. Overrides raise four build-time packages (`cross-spawn`, `glob`, `minimatch`, `tar`) past their
  advisories: `npm audit` reports none, with and without development dependencies.
- See [SECURITY.md](SECURITY.md) and the [qualification record](docs/qualification.md#security-audit-for-100).

### Packaging

- Published from a GitHub Actions workflow with npm trusted publishing and provenance: the tarball is built and
  verified on Linux, and the committed bundle must be reproduced byte for byte.
- Shared modules copied from OpenCode Extension Manager are hashed with LF line endings, so the check that they are
  unchanged holds on Linux as well as Windows.

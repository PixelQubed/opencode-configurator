# Architecture

```
Settings page (window)                Main process                           OpenCode server
  src/gui/page.tsx  ──Ipc──────────▶  src/main/index.ts  ──HTTP──────────▶  /openapi.json  /api/info
  src/gui/form.tsx    configurator.main  src/main/configurator.ts           /api/config  /api/model
  src/gui/models.tsx  snapshot           src/main/files.ts  (atomic write)  /api/agent  /api/config/shell
  src/gui/rules.tsx   preview / save     src/main/sidecar.ts                /api/project  /api/event (SSE)
  src/gui/catalogue.tsx history / rollback                                  /api/mcp
  src/gui/model.ts    mcpAction  ───────────────────────────────────────▶  POST /api/experimental/mcp/{name}/connect|disconnect
                      ◀── changed ──────  (server events, global folder watcher)
```

## Layers

| Folder | Role | Depends on |
| --- | --- | --- |
| `src/shared/` | Unmodified copies of Extension Manager modules (JSONC editing, schema validation and masking, form helpers), pinned by hash in `SOURCE.json` | `jsonc-parser` |
| `src/core/` | Pure logic: schema dereferencing, setting descriptions (`descriptions.ts`), merge rules and provenance, layer placement, permissions, models, diagnostics, history, diff, list edits | `src/shared/` |
| `src/main/` | Main process: reads the server and files, plans and writes saves, keeps history | `src/core/`, Node |
| `src/gui/` | The settings page and its controls: `page.tsx` (tabs, wiring), `toolbar.tsx` (scope, file, search), `form.tsx` (generated rows, title tooltips, entries), `select.tsx` (the app's select with safe keys), `format.ts` (labels, provider names, numbers), `inspect.tsx` (where a value comes from), `pending.tsx` (the pending-changes bar and the review and diff dialogs), `models.tsx`, `catalogue.tsx` (the model table, agent and MCP facts) and `rules.tsx` (the dedicated editors) | `src/core/`, Solid, the plugin SDK |

`src/core/` has no I/O and is covered by unit tests; `src/main/configurator.ts` is covered by integration tests
against temporary folders and a fake server, and was driven against a real 2.4.5 server. The window is built with the
SDK's own components (`Select`, `Switch`, `Button`, `Menu`, `Tooltip`, `Dialog`), the app's theme tokens and a
stylesheet whose every class is prefixed `cfg-`, so it follows the app's look and both themes.

## The schema and its text

`src/core/schema.ts` reads `/openapi.json`, dereferences the configuration schema and passes it through `annotate()`
in `src/core/descriptions.ts`. The server's OpenAPI document keeps almost none of the descriptions OpenCode's own
schema carries, so `annotate()` adds, per setting path: a description, an example (shown under the description and
as the placeholder), a readable title where the key does not read well, labels for enum values, and a link into
opencode.ai/docs. Every title goes through `titleCase()`. A description the server does publish wins, so a newer
server's text replaces the table's; a test fails if a 2.4.5 setting has no description or a link leaves
opencode.ai/docs.

## Rows and titles

Each setting is a row (`Shell` in `form.tsx`): title, documentation button, tags, description, example, then the
control. The setting's key and its provenance state are not printed on the row: they are the title's tooltip
(`TitleTip`), and clicking the title opens the inspection. The Required and Modified tags are shown only while the
row is hovered or focused. Inside a named entry (an agent, a provider, an MCP server), `Group` puts the settings the
entry sets, the ones it must set and the ones that describe it (`ENTRY_KEYS`) first, and folds the rest under
**More settings**; which settings are first is decided when the entry opens, so focus does not jump while typing.

Desktop 2.4.5's `Select` finds an option with the selector `[data-key="<value>"]`, built without escaping, so a
value with a quotation mark or backslash throws when the list opens. `src/gui/select.tsx` wraps it: the app sees
the keys `o0`, `o1`… and the page maps them back to its own values.

## Saving

1. The window keeps a draft per file: the value it started from (`base`), the edited value and the file's hash.
2. `preview` and `save` both run `plan`: the file must be one the server reads for the scope (or `service.json`),
   and the path used is the one the server listed, not the window's spelling of it; its hash must match; it must
   parse. The changed settings (`base` → value) are unmasked, a moved hidden value is
   refused, and only those settings are edited (`src/core/list-edit.ts`, then `src/shared/core/jsonc-edit.ts`).
   The result must parse and the touched settings must validate.
3. `save` writes atomically (a temporary file with an unpredictable name, created exclusively; a drift check; a
   rename) and records a history entry of setting paths and
   non-credential values.
4. `rollback` restores an entry's `before` values when every setting still holds that entry's `after`; otherwise
   it refuses and names the settings that changed.

Credentials never leave the main process unmasked; the diff is redacted with every credential value in the file.

## Server details

- **Models.** `GET /api/model` returns each model with its settings, which can hold an API key and headers.
  `src/core/models.ts` copies only descriptive fields (limits, cost, capabilities, inputs and outputs, variants,
  status) into the snapshot, so credentials never reach the window.
- **MCP.** `GET /api/mcp` gives each server's status. Connect and Disconnect call the server's experimental MCP
  endpoints, which change only the running server, never a file. The configurator refuses a server the running
  server does not list (an unsaved entry) and returns the status after the action, or the error with the current
  status. It does not use the endpoint that adds a server at run time.
- **Agent rules with a draft.** `withDraft` in `src/core/permissions.ts` finds the edited file's rules inside an
  agent's list from `/api/agent` (all files' top-level rules, then all files' rules for the agent) and puts the
  draft in their place. When the place cannot be found, the page shows the server's list and says so.

## Shared code with Extension Manager

The configurator must not require Extension Manager, so the qualified modules are vendored rather than imported.
`npm run sync-shared -- <extension-manager checkout>` copies them, refuses files with uncommitted changes there,
and records their source commit and hashes; a test fails if a copy is edited here. Modules adapted rather than
copied (the main-process file writer and server client, the window model, the form rows and styles) name their
origin in a header. Publishing the shared modules as a package both plugins depend on is an owner decision left
for later.

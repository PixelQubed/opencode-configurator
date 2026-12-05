# Architecture

```
Settings page (window)                Main process                           OpenCode server
  src/gui/page.tsx  ──Ipc──────────▶  src/main/index.ts  ──HTTP──────────▶  /openapi.json  /api/info
  src/gui/form.tsx    configurator.main  src/main/configurator.ts           /api/config  /api/model
  src/gui/models.tsx  snapshot           src/main/files.ts  (atomic write)  /api/agent  /api/config/shell
  src/gui/rules.tsx   preview / save     src/main/sidecar.ts                /api/project  /api/event (SSE)
  src/gui/model.ts    history / rollback
                      ◀── changed ──────  (server events, global folder watcher)
```

## Layers

| Folder | Role | Depends on |
| --- | --- | --- |
| `src/shared/` | Unmodified copies of Extension Manager modules (JSONC editing, schema validation and masking, form helpers), pinned by hash in `SOURCE.json` | `jsonc-parser` |
| `src/core/` | Pure logic: schema dereferencing, merge rules and provenance, layer placement, permissions, models, diagnostics, history, diff, list edits | `src/shared/` |
| `src/main/` | Main process: reads the server and files, plans and writes saves, keeps history | `src/core/`, Node |
| `src/gui/` | The settings page and its controls | `src/core/`, Solid, the plugin SDK |

`src/core/` has no I/O and is covered by unit tests; `src/main/configurator.ts` is covered by integration tests
against temporary folders and a fake server, and was driven against a real 2.4.5 server.

## Saving

1. The window keeps a draft per file: the value it started from (`base`), the edited value and the file's hash.
2. `preview` and `save` both run `plan`: the file must be one the server reads for the scope (or `service.json`);
   its hash must match; it must parse. The changed settings (`base` → value) are unmasked, a moved hidden value is
   refused, and only those settings are edited (`src/core/list-edit.ts`, then `src/shared/core/jsonc-edit.ts`).
   The result must parse and the touched settings must validate.
3. `save` writes atomically (temporary file, drift check, rename) and records a history entry of setting paths and
   non-credential values.
4. `rollback` restores an entry's `before` values when every setting still holds that entry's `after`; otherwise
   it refuses and names the settings that changed.

Credentials never leave the main process unmasked; the diff is redacted with every credential value in the file.

## Shared code with Extension Manager

The configurator must not require Extension Manager, so the qualified modules are vendored rather than imported.
`npm run sync-shared -- <extension-manager checkout>` copies them, refuses files with uncommitted changes there,
and records their source commit and hashes; a test fails if a copy is edited here. Modules adapted rather than
copied (the main-process file writer and server client, the window model, the form rows and styles) name their
origin in a header. Publishing the shared modules as a package both plugins depend on is an owner decision left
for later.

# Shared code and open questions

The Configurator is one of several OpenCode plugins by the same author, each in its own repository. It must not
require any of them, so code it shares is copied rather than imported. These are the open questions that follow.

| # | Observation | Possible answer |
| --- | --- | --- |
| 1 | Three modules from OpenCode Extension Manager (JSONC minimal edits, schema validation and credential masking, form helpers) are vendored under `src/shared/`, pinned by hash in `SOURCE.json`. Other plugins that edit settings need the same code. | Publish them as one small package that both plugins depend on; `scripts/sync-shared.mjs` and its hash test then go away. |
| 2 | The shared JSONC editor replaces a changed list whole, reformatting every item. The Configurator adds item-by-item list edits in `src/core/list-edit.ts`. | Move list edits into the shared module, so every plugin that saves settings keeps list formatting. |
| 3 | Configuration precedence, merge rules and the "ignored by the server" check (file text compared with the server's decoded copy) were reconstructed from the OpenCode 2.4.5 server bundle. | Keep [precedence.md](precedence.md) as the shared reference and re-check it on each OpenCode upgrade; ask OpenCode to expose the server's own combined configuration and its diagnostics for skipped values, which would replace the computed "value in effect" with an observed one. |
| 4 | The plugin SDK cannot open another plugin's settings page, so plugins cannot link to one another. | A documented cross-plugin navigation call, or a shared description of a plugin's options that both plugins read. See [interoperability.md](interoperability.md). |

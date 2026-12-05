# Shared infrastructure: observations and proposals

The configurator is developed alongside other OpenCode plugins, each in its own repository. These are proposals
for the owner. None is implemented here: the configurator keeps its own copies until a shared solution exists.

| # | Observation | Proposal |
| --- | --- | --- |
| 1 | The configurator vendors three Extension Manager modules (JSONC minimal edits, schema validation and credential masking, form helpers), pinned by hash. Other plugins that edit settings will need the same code. | Publish them as one small package (for example `@pixelqubed/opencode-config-kit`) that both plugins depend on; `scripts/sync-shared.mjs` and its hash test then go away. |
| 2 | The shared JSONC editor replaces a changed list whole, reformatting every item. The configurator adds item-by-item list edits in `src/core/list-edit.ts`. | Move list edits into the shared module (1), so Extension Manager's settings saves keep list formatting too. |
| 3 | Each repository has its own isolation scripts (`iso-env.ps1`, Desktop start and stop, foreground-window check), copied and adjusted. | One qualification toolkit: profile creation (including the `AppData` folders Desktop needs), environment, safe start and stop by exact profile path, foreground check. |
| 4 | Ports are chosen by hand in the 2889x–2899x range, where several agents' servers now listen (28894, 28961, 28971, 28991, 28994, 28995). A clash is caught only at start. | A machine-local port registry (a file each profile reserves a block in), read by the toolkit (3). |
| 5 | Every Desktop profile shares one installed binary and updater; an update installed from any profile closes every Desktop, live ones included. The configurator's profile replaces its updater cache folder with a file so it cannot download an update. | Make this part of the toolkit (3), or ask upstream for a supported switch to turn off updates in test profiles. |
| 6 | Configuration precedence, merge rules and the "ignored by the server" check (file text compared with the server's decoded copy) were reconstructed from the 2.4.5 bundle. | Keep `docs/precedence.md` as the shared reference, re-checked on each OpenCode upgrade; ask upstream to expose the server's own diagnostics for skipped values. |

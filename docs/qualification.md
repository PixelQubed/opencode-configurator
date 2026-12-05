# Qualification

## Isolated profile and reservations

Other plugins are qualified on the same machine at the same time, so this profile reserves its own resources and
the scripts refuse to start when another process holds one of its ports.

| Resource | Reserved |
| --- | --- |
| Profile root | `P:\Git\tools\opencode-configurator\.qualification` (ignored by Git), used as `OPENCODE_DESKTOP_TEST_ROOT` |
| Home, AppData, config, data, cache, state | Inside the profile root |
| Headless server (`serve.ps1`) | `127.0.0.1:28990` |
| Isolated Desktop's background service (`service.json`) | `127.0.0.1:28991` |
| Processes stopped by `desktop.ps1` | Only those whose command lines (or every child's) carry the exact profile root |

The plugin is listed only in this profile's global configuration. Nothing here is pushed, published or added to
any other profile without the owner's approval.

## M1 (2026-12-05)

Windows 11 x64, OpenCode CLI and Desktop 2.4.5, Bun 1.3.14, Node 24 (Desktop runtime), branch
`feat/m1-configuration-editor`. Every run used the isolated profile in `.qualification/` (ignored by Git): every
`OPENCODE_*` variable cleared, and home, AppData, config, data, cache and state inside that folder. The live
profile was never read for writing and never started or stopped.

### Automated checks

| Check | Result |
| --- | --- |
| TypeScript (`tsc --noEmit`) | Passed |
| Bun tests | 32 passed, 0 failed (107 assertions): schema, merge rules and provenance, permissions, models, masking, history, diff, list edits, and the configurator against temporary folders and a fake server |
| Vite build | `dist/gui-experimental.cjs`, 146 kB (43 kB gzip) |
| Shared modules | Hashes equal `SOURCE.json` (Extension Manager commit `c76a267`) |

### Against a headless 2.4.5 server

`.qualification/harness.ts` drove `src/main/configurator.ts` against `opencode serve` on `127.0.0.1:28990`, with
global `opencode.json` and `opencode.jsonc`, a Git project with `opencode.json` and `.opencode/opencode.jsonc`.

| Check | Observed |
| --- | --- |
| Layers | Global `.json`, global `.jsonc`, project `.json`, project `.jsonc` (absent), `.opencode/opencode.json` (absent), `.opencode/opencode.jsonc`, in that order, each marked read or not |
| Diagnostics on the test files | Both global files present; global `experimental` replaced by the project's |
| Save to global `.jsonc` (`default_agent`, one rule appended) | Comment kept; the one-line rule list kept as written with the new rule appended; preview said "live" |
| Live reload | `/api/config` showed the change after 253 ms; events `config.updated`, `provider.updated`, `model.updated`; in a separate run `/api/agent` showed the extra rule after 254 ms |
| Stale save (old hash) | Refused, nothing written |
| Rollback | File byte-identical to before the save |
| File outside the server's list | Refused, nothing written |
| Hand-edited invalid project file | `share: "sometimes"` reported as ignored with the reason; `mystery` as an unknown setting; `model: "nope/none"` as an unavailable provider |

First run finding, fixed: the shared JSONC editor replaced a changed list whole, so adding a rule reformatted the
other rules and a rollback was not byte-identical. `src/core/list-edit.ts` now appends, removes or replaces items
individually in the list's own style.

### Isolated Desktop

| Check | Observed |
| --- | --- |
| Updater | Desktop 2.4.5 reported "up-to-date" (latest 2.4.5). The isolated profile's updater cache path is a file, so it cannot download or install an update that would close every Desktop |
| Start | First start exited with "Failed to get 'appData' path": the redirected `AppData\Roaming` did not exist. Created; the next start ran |
| Background service | Isolated service on `127.0.0.1:28991` (its own `service.json`) |
| Plugin | `/api/plugin` lists `configurator`, local, features `server` and `gui`, status `active` |
| Settings page, visual | **Not yet checked**: control of the Desktop window was not granted in this run |

### Stable installation

The live global `opencode.json` was last modified 2026-12-05 06:20 (hash `74F6A5AFCC19…`) and `opencode.jsonc`
2026-12-04 08:57, both before this repository was created (07:11). The live service (PID 62480) and the review
profile's service (3736) kept running. Another project's isolated Desktop (PID 48004) was running and was not
touched.

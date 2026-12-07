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
| Bun tests | 33 passed, 0 failed (113 assertions): schema, merge rules and provenance, permissions, models, masking, history, diff, list edits and property removal, and the configurator against temporary folders and a fake server |
| Vite build | `dist/gui-experimental.cjs`, 147 kB (43 kB gzip) |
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
| Settings page | Settings → Configuration renders every tab: General, Models (12 models available), Agents, Permissions, MCP, Skills & commands, Context, Server & terminal, Experimental, Other, JSON, Sources, Diagnostics, History. Tags show Default, Set here, Inherited and Adds |
| Permissions | Rule editor, effective rules with their files (`Ask shell *` from global `.json`, `Allow shell git *` from global `.jsonc`), request tester ("Ask: decided by rule 6") and each agent's rules |
| Server & terminal | `service.json` form: port 28991 with its range, password shown as `«hidden»` and kept unless replaced |
| Diagnostics | One note: both global `opencode.json` and `opencode.jsonc` exist, `.jsonc` read second |
| Edit, review, save | Added agent `build` with model `opencode/big-pickle` from the model picker; the review dialog showed the diff and "applies within a few seconds"; saved with a toast; the isolated server's `/api/agent` then gave Build the model `opencode/big-pickle` |
| Roll back from History | Confirmation dialog, then the file's hash equal to before the save (`5FA396820C41…`) |

Defects found in the Desktop run and fixed (each re-checked in the Desktop after the fix):

| Defect | Fix |
| --- | --- |
| Rolling back the added agent restored the values but spread the one-line rule list above it over several lines: `jsonc-parser`'s `modify` re-formats the lines around a removed property | `removeProperty` in `src/core/list-edit.ts` takes out only the property and its comma (or its own lines), checked against the expected value; regression test added |
| The Scope select showed nothing for the global scope (its value was an empty string) | A non-empty option value for global |
| Number settings showed "Allowed: ≤ 9007199254740991" (the schema's integer bound) | Bounds of ±(2^53 − 1) are not shown |
| An agent, provider or server entry closed after each edit | Entries are keyed by name, so they stay open |
| A save already rolled back still offered Roll back (it would only be refused) | The button is hidden for saves with a later rollback |

Not checked visually: a project scope (the isolated Desktop had no project open; the headless run covers project files) and a reasoning-variant choice (the model chosen offered none; covered by unit tests).

### Stable installation

The live global `opencode.json` was last modified 2026-12-05 06:20 (hash `74F6A5AFCC19…`) and `opencode.jsonc`
2026-12-04 08:57, both before this repository was created (07:11). The live service (PID 62480) and the review
profile's service (3736) kept running. Another project's isolated Desktop (PID 48004) was running and was not
touched.

## M2 (2026-12-05)

Same machine, versions and isolated profile as M1, branch `feat/m2-depth-and-polish`. The isolated profile's
global `opencode.json` gained two MCP servers for this run: `echo`, a minimal stdio server in
`.qualification/mcp-echo.mjs` (one tool, no network or files), and `broken`, whose command does not exist.

### Automated checks

| Check | Result |
| --- | --- |
| TypeScript (`tsc --noEmit`) | Passed |
| Bun tests | 40 passed, 0 failed (158 assertions). New: merge rules of the remaining settings, comment-keeping removal, reordering, agent rules with a draft, the model catalogue never carrying credentials (the fake server returns an API key and an authorisation header), MCP status, connect, failure and refusal |
| Vite build | `dist/gui-experimental.cjs`, 164 kB (48 kB gzip) |

### Isolated Desktop

| Check | Observed |
| --- | --- |
| Model catalogue | Models tab lists the server's 12 models under `opencode`, each with context, output, price ("free"), extra inputs, tools and variant count; a beta model is tagged Beta |
| Model picker | Choosing DeepSeek V4.1 Flash Free showed "Server: context 200K · output 32K · free · also reads image · tools · 3 variants"; its variants were low, high and max; choosing high gave the draft `opencode/deepseek-v4.1-flash-free#high`. Discarded |
| MCP status | `echo` Connected, `broken` Failed, in each entry's summary and body |
| Disconnect, Connect on `echo` | Not connected, then Connected, each with a toast; the entry stayed open |
| Connect on `broken` | Failed, with the server's error in the entry ("MCP server process exited with code 1: … is not recognized …") and an error toast |
| Agent rules with a draft | Added `shell rm *` deny in global `opencode.json` without saving. Every agent showed "Includes unsaved changes"; Build's list showed the saved `shell *` as "This file #1" and the new rule as "Unsaved #2" at the place the server would put them; the tester gave "Deny: decided by rule 7 (shell rm *)" for `rm -rf /`. Discarded |
| Keyboard | Section tabs move with the arrow keys and show a focus ring; Tab enters the panel. In a new rule, typing a pattern and pressing Tab moved to the same row's Effect select; Enter, arrow and Enter chose Deny; Tab moved on to Move up |

Defects found in the Desktop run and fixed (each re-checked in the Desktop):

| Defect | Fix |
| --- | --- |
| An MCP entry closed after Connect or Disconnect: the settings group rebuilt its rows whenever a value changed | Groups, lists, maps and rule lists are keyed by name or position, so rows (and keyboard focus) stay |
| The variant select was blank for the default variant (an empty option value) | A non-empty value for "Default variant" |
| With a draft, every rule of the edited file was marked unsaved, numbered by its place in the agent's whole list | Only rules the draft adds or changes are marked unsaved; the file's rules are numbered by their place in the file |

### Screen reader

No screen reader's speech could be observed in this run, so there was no screen-reader pass. Instead, a static
review checked that every input, select, text area and icon button in `src/gui/` has an accessible name (a
`<label for>`, an `aria-label` or the SDK's `label`); none lacked one. Issues and errors use `role="alert"` or
`role="status"`. A pass with Narrator or NVDA remains open.

### Not checked visually

The comment-keeping removal and the reordering of list items (covered by unit tests), every section's layout
again after M1, and a project scope.

### Stable installation

The live service (PID 62480) and the review profile's service (3736) kept running; the isolated Desktop and its
server were stopped at the end by `desktop.ps1 -StopOnly`, which stops only processes carrying this profile's path.
The live global `opencode.jsonc` is unchanged (2026-12-04 08:57). The live global `opencode.json` was modified at
2026-12-05 15:14:43 (now `E33561E8F675…`, 3547 lines), after M1's record of 06:20 (`74F6A5AFCC19…`). Nothing in it
comes from this work (no configurator path, test MCP server or test rule), and nothing in the isolated profile was
written at that time; the change was made outside this work and was left as it is.

## UI pass (2026-12-05)

Owner report: parts of the page looked squashed, and its categories did not follow OpenCode's look.

**Reference.** The native Settings pages of the installed Desktop 2.4.5 (Preferences, Appearance, Providers, Models,
Extensions, Server, Experimental), seen in the isolated Desktop, and their stylesheet's metrics read from the
installed app: section headings 13px/530, lists with a 20px inset on `bg-layer-01` with a 0.5px muted edge, rows
with 13px titles and 13px muted descriptions, pill sub-tabs 24px high on a 32px strip, sections 32px apart, inputs
28px high and 280px wide.

**Causes found.** Fourteen tabs wrapped onto two lines. The rows were tighter than the native ones, with the key and
tags on the title line. The wide-row rules used descendant selectors, so every row inside a list or a collection
entry was stretched to full width (switches as bars, fields under their labels). A section of one object setting
(`mcp`) repeated its heading with an extra level of indentation. The narrow rule layout followed the window's width,
not the page's.

**Run.** The isolated Desktop could not be relaunched without taking keyboard focus, which the owner asked to avoid
("continue in the background"). The page was therefore checked in a harness (`.qualification/ui/`, not tracked): the
real page, styles and copy, a snapshot recorded from the isolated headless server on 28990 (12 models, 2 MCP
servers, the 2.4.5 schema), the installed Desktop's own stylesheets, and simple stand-ins for the app's components
(buttons, selects, switches), rendered in the built-in browser pane.

| Check | Result |
| --- | --- |
| Typecheck, tests, build | Passed; 41 tests (new: labels keep acronyms such as MCP and URL in capitals); bundle 169 kB (49 kB gzip) |
| Every tab at page widths 800, 560 and 440 px, every entry open | No horizontal overflow (apart from entry summaries, which end in an ellipsis by design) and no row whose text overlaps its control. Before the container-query fix, permission rules overflowed at 560 px |
| Nested rows in an MCP entry | Switches at the row's end, fields beside their labels |
| Contrast on a list, dark theme | Titles 14.9:1, descriptions and keys 7.0:1, idle tabs 8.2:1 |
| Contrast on a list, light theme | Titles 17.3:1, keys and tags 6.4:1 |

**Not yet checked.** The page in the real Desktop with its own components (select, switch and button sizes come from
the app and may differ from the stand-ins), keyboard focus order on the new tab strip, and the sticky save bar.

## UX refinement

Owner request: make editing `opencode.jsonc` by hand feel like the less convenient alternative. Built in six
milestones, each tested, recorded in the changelog and committed (toolbar and search; provenance; pending-changes bar;
editors; interoperability).

**Verification boundary.** Everything below was checked in the headless harness (`.qualification/ui/`, not tracked):
the real page, styles and copy, a snapshot recorded from the isolated headless server (port 28990), the installed
Desktop's own stylesheets, and stand-ins for the app's components (button, select, switch, tooltip, menu, dialog)
rendered in the built-in browser pane. **No part of this has been checked in the real Desktop.** The screen was not
used, as the owner asked for background work; the native Desktop check remains outstanding for the previous passes
too (the app's own select, switch and button sizes; focus order; the sticky bar; the real Menu, Tooltip and Dialog).

| Check | Result |
| --- | --- |
| Typecheck, tests, build | Passed; 48 tests (new: setting search, merge trace, changed settings); bundle 191 kB (55 kB gzip) |
| Search "compaction", "default agent", "token" | Results ranked by name, key, then description; choosing one switches to its tab, opens what holds it, scrolls, focuses and flashes it; Escape clears |
| Search "small model" | No result, correctly: the 2.4.5 schema has no `small_model` |
| Toolbar | Scope, file by name; path in the tooltip; Copy path and Show in folder reached the stand-in host calls with the right path and a toast |
| Provenance | Default vs Not configured follows whether the schema states a default; an inherited setting opens an inspection listing both files, the rule, and Edit this file, which switched the file and focused the setting |
| Inspection honesty | The value in effect is labelled as computed by the server's rule and not read back from the server (the server reports no combined value); unconfirmed rules are marked assumed |
| Pending bar | Count, scope and file; an overridden change (default agent edited in `opencode.json` while `opencode.jsonc` sets it) reported as not taking effect; one error and one warning with Show buttons that jump to the setting; the live note; Preview diff opens read-only |
| Editors | Duplicate opens the copy; a built-in agent is customised with one click and shows what the server reports; a variant chosen in the catalogue became the `model` setting |
| Width 440 px | The toolbar wraps, the pending bar stays on one row, and no element overflows |
| Themes | Search results and tags checked in the light theme; dark throughout |
| Reduced motion | The flash and the disclosure arrow have static fallbacks under `prefers-reduced-motion` (by stylesheet; not exercised) |

**Findings.** The server's schema has no `small_model`. The server reports no combined (effective) configuration, so
the value in effect is always computed. A harness stand-in `<select>` showed its first option when its value was
unset; that is the stand-in, not the page.

## Native pass for 1.0.0 (2026-12-06 to 2026-12-07)

Owner requests: describe every setting, add examples and documentation buttons, fix a drop-down that blanked the
page, fix capitalisation, then a series of layout reviews (padding, tags only on hover, the key and state as the
title's tooltip, the model catalogue as a table with variant pills, a cleaner agent entry, aligned permission
rules).

**Verification boundary.** Each change was first checked in the harness, then in the **real OpenCode Desktop 2.4.5**
in the isolated profile (window 1800 × 1250 px, about 1440 CSS px), captured with `PrintWindow` from that window
only. The owner reviewed the result and accepted the layout on 7 December 2026.

| Check | Where | Result |
| --- | --- | --- |
| Typecheck, tests, build | `npm run check` | Passed; 59 tests (new: every 2.4.5 setting has a description; documentation links stay on opencode.ai/docs; Title Case keeps minor words and acronyms); bundle 246.2 kB (71.6 kB gzip) |
| Drop-down blank page | Desktop | Every select opens; enum values with quotation marks and Windows paths no longer throw. Cause: Desktop's `Select` builds `[data-key="…"]` without escaping |
| Descriptions, examples, documentation button | Desktop | Shown on General; Username's example is Lily; the button opened the Update section of opencode.ai/docs in the system browser |
| Title tooltip | Desktop | Hovering Update and Share showed the key, the state (Not configured, Configured) and why |
| Capitalisation | Desktop | Titles and headings in Title Case (Time Zone, Effective Top-Level Rules, Test a Request); file names as written |
| Model picker | Desktop | Options read "Big Pickle — OpenCode"; the edit button sits beside the picker |
| Model catalogue | Desktop | One row per model, columns aligned, provider not broken mid-word, variants as pills on their own line (X-High for `xhigh`), a wrapped Supports list never starts a line with "·" |
| Agent entry | Desktop | Collapsed: name, mode tag, description. Open: server facts without a repeated description, Model, Description (shown whole), Mode, Permissions, "More settings (6)", name last; built-in agents to customise as pills |
| Permission rules | Desktop | Coloured bars on the title's left edge, headings over their columns, single description; effective list in fixed columns |
| Wide Mode | Desktop | See [interoperability.md](interoperability.md#wide-mode) |
| README screenshots | Desktop | Retaken from the isolated window and cropped so no local path, real project or open scope list shows |

**Not checked.** The light theme in Desktop for this pass, a screen reader, and keyboard order through the new
catalogue table (each name is a button, so it is reachable; the order was not walked).

### Linux build and package (2026-12-07)

The revision `cba45b1` was exported with `git archive` (LF line endings) and run through
`.qualification/linux-qualify.sh`, which mirrors the publish workflow's qualify job, in Fedora Linux 44 under WSL 2
(kernel 6.18.58.1, x86_64) with Node 24.23.0, npm 11.21.3 and Bun 1.3.14.

| Step | Result |
| --- | --- |
| `npm ci --ignore-scripts` | 290 packages; esbuild 0.28.2 linux x64 loads |
| `bun run check` | 59 pass, 0 fail; build 246.16 kB (71.59 kB gzip) |
| Committed bundle reproduced | Identical: `9dbcce35fd5d…71393` before and after the build |
| `npm audit --omit=dev`, `npm audit` | 0 vulnerabilities each |
| Pack and verify | 46 files, dist-tag `latest` |
| Clean production install of the tarball | 2 packages (the plugin and `jsonc-parser` 3.3.1); the SDK peers optional and absent |
| Tarball SHA-256 | Linux `2bfd42e13ebdd420ee8aa3de43c45a7c3afec262328d6eb72df4d4f4edbdb039`, equal to the Windows pack of the same revision (`node scripts/pack.mjs HEAD`) |

## Security audit for 1.0.0

A review of the boundary SECURITY.md describes, done before the first release, re-run on 7 December 2026 after the
native pass. It covered what the window can ask the main process to do, what leaves the main process, what is
written to disk, what is installed, and how a release is built.

| Area | Finding | Outcome |
| --- | --- | --- |
| Which file a save writes | The main process matched the window's path against the server's list ignoring case, then wrote the window's spelling. On a case-sensitive file system that could be another file | Fixed (`ad5e776`): the path written is the one the server listed. Test: "the path the server lists, not the spelling the window sent" |
| Temporary file | The file written before the rename had a predictable name, so a link planted there could redirect the write | Fixed (`ad5e776`): unpredictable name, created exclusively; none is left behind after a write or a refusal (tested) |
| Credentials to the window | Values under credential-like names, write-only schema values and `env`, `environment` and `headers` are masked; a moved hidden value is refused; the diff is redacted | Confirmed by tests ("masks credentials…", "changes only the edited setting, keeping … hidden credentials", "diff redacts credentials", "service env values are all masked") |
| Model list | The server's model list carries each model's settings, headers and body, which can hold an API key | Confirmed: only descriptive fields are copied (test: "the model catalogue … never the server's settings or headers"); the native table shows only those |
| History | Records setting paths and non-credential values only; a credential change cannot be rolled back | Confirmed (test: "history keeps no credentials…") |
| Server actions | Only Connect and Disconnect for an MCP server the server lists; no file is written | Confirmed (test: "MCP servers are listed … connected or disconnected on request") |
| Links | The documentation button opens a fixed `https://opencode.ai/docs/…` address through Desktop's `openExternal` | New in this pass. Confirmed: links are built from a constant root, and a test fails for any other address |
| Rendering | Every value is rendered as text; no HTML from the server or files is inserted | Confirmed by reading the GUI code: no `innerHTML` |
| Dependencies | One runtime dependency (`jsonc-parser` 3.3.1). The SDK packages are optional peers. Overrides lift `cross-spawn`, `glob`, `minimatch` and `tar` in the build tree past their advisories | `npm audit` and `npm audit --omit=dev`: 0 vulnerabilities on 7 December 2026 |
| Release | Built on Linux from the lockfile with no install scripts; the committed bundle must be reproduced; the publish job runs no repository code and publishes the verified tarball by hash with a short-lived trusted-publishing token; actions pinned by commit | Confirmed by reading `.github/workflows/publish.yml`. Not yet run: the repository does not exist on GitHub until the owner approves |

Known limits that remain are listed in [SECURITY.md](../SECURITY.md#known-limits).


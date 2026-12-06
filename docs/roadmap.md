# Roadmap

Each milestone ends with tests, a build and qualification in an isolated profile. Nothing is published without the
owner's decision.

## M1 — First functional configuration editor (delivered)

| Area | Delivered |
| --- | --- |
| Schema | Read from the running server's `/openapi.json` (`Config.InfoEncoded`), cached by the server version from `/api/info` |
| Scopes | Global, and each project the server knows; every file the server reads for the scope, including files not created yet |
| Sections | General, Models, Agents, Permissions, MCP, Skills & commands, Context, Server & terminal, Experimental, Other, whole-file JSON |
| Controls | Generated from the schema; model picker with reasoning variants; ordered permission rules; named collections (agents, providers, MCP servers, commands); unions and `type`-selected forms; default agent and shell pickers |
| Provenance | Each setting tagged default, set here, inherited, overridden, adds or set later, with the value in effect and the file responsible |
| Safety | Previewed, minimal saves that keep comments, formatting, unknown settings and credentials; refusal of stale or invalid edits and of files the server does not read; history and conflict-checked rollback |
| Restart notes | Live reload, Desktop relaunch for plugins, service restart for `service.json` |
| Diagnostics | Parse errors, ignored and invalid settings, unknown settings, shadowed permission rules, unavailable models and variants, missing default agent, unknown shell, plain credentials in project files |
| Service | `service.json` form with masked password and environment |

## M2 — Depth and polish (this branch)

| Planned | Delivered |
| --- | --- |
| Visual Desktop qualification, keyboard and screen-reader passes | Desktop runs of the new MCP, Models and Permissions views; keyboard pass (section tabs by arrow keys, rule rows, selects, focus kept while editing). Screen reader: a static review of accessible names only, since no reader output could be observed (see [qualification](qualification.md)) |
| Per-agent effective permissions with unsaved changes | Each agent's whole list as the server evaluates it, with the edited file's draft in its place; rules marked as from this file or unsaved; the request tester uses the same list |
| Provider model catalogue | Catalogue of the server's models (limits, prices, inputs, capabilities, variants, status), facts under the model picker and in each `providers.*.models` entry; credentials the server returns with a model never reach the window |
| MCP status and test connection | Status of each server from `GET /api/mcp`; Connect, Reconnect and Disconnect through the server's own MCP endpoints, which change the running server only |
| Comments with removed items; item-by-item reordering | Comment lines directly above a removed item go with it; reordering moves whole items with their comments |
| Merge rules still unverified | Verified from the 2.4.5 bundle for every setting the server combines; `share`, `username`, `enterprise`, `update` and `lsp` stay marked unverified because clients read them, not the server's configuration code |
| UX refinement (owner request) | Compact toolbar and search; provenance states and inspection; pending-changes bar; duplicate, catalogue selection, rule effects, MCP folds. Checked in the headless harness only; the Desktop check is pending |
| UI pass (owner request) | Native settings look: eight tabs (General, Models, Agents, Permissions, Extensions, Files, Diagnostics, History) with headed sections, native list, row and input metrics; nested rows no longer stretched. Checked in a headless harness; the Desktop check is pending |

## M3 — Wider configuration

- `$OPENCODE_CONFIG` and managed documents shown side by side with what they override.
- Agent and command files (`.opencode/agent/*.md`, `command/*.md`) alongside JSON configuration.
- Import and export of a scope; copy a setting between scopes.
- Version upgrade check: compare the cached schema with a new server's and list settings that changed.

## M4 — Release

- Package contents and size review, licence notices, `npm pack` qualification.
- Release candidate under `next`, then stable, on the owner's decision.

# Roadmap

Each milestone ends with tests, a build and qualification in an isolated profile. Nothing is published without the
owner's decision.

## M1 — First functional configuration editor (this branch)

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

## M2 — Depth and polish

- Visual Desktop qualification of every section, including keyboard and screen-reader passes.
- Per-agent effective permission view that includes unsaved changes.
- Provider model catalogue (`providers.*.models`) with the server's model metadata.
- MCP server status and a "test connection" action using the server's own MCP endpoints.
- Comments kept with a removed list item; reordering lists item by item.
- Merge rules for the settings still marked unverified.

## M3 — Wider configuration

- `$OPENCODE_CONFIG` and managed documents shown side by side with what they override.
- Agent and command files (`.opencode/agent/*.md`, `command/*.md`) alongside JSON configuration.
- Import and export of a scope; copy a setting between scopes.
- Version upgrade check: compare the cached schema with a new server's and list settings that changed.

## M4 — Release

- Package contents and size review, licence notices, `npm pack` qualification.
- Release candidate under `next`, then stable, on the owner's decision.

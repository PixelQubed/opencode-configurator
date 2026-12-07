# Roadmap

## 1.0.0 (not yet released)

The first release. It edits all of OpenCode's configuration from one Settings page, with every change previewed and
every save reversible. The Desktop plugin API it builds on is still marked experimental by OpenCode, so a new
OpenCode release may need a new version of this plugin; the page reads its settings from the running server's own
schema, which keeps most upgrades free.

| Area | In 1.0.0 |
| --- | --- |
| Schema | Read from the running server's `/openapi.json` and cached by server version; settings the server does not describe are not offered |
| Explanations | A description, an example for typed fields and a documentation link for every 2.4.5 setting; the key and provenance state in the title's tooltip |
| Scopes and files | Global and each known project; every file the server reads for the scope, including files that do not exist yet; `service.json` |
| Tabs | General, Models, Agents, Permissions, Extensions, Files, Diagnostics, History |
| Finding settings | A compact toolbar (scope, file, search) and a search across every tab by name, key or description |
| Provenance | Default, Not configured, Configured, Inherited, Overridden, Modified; an inspection of every file's part, the merge rule and the value in effect (computed, since the server reports none) |
| Editors | Generated controls; model picker with reasoning variants and the server's model catalogue; agents with duplicate and customise; ordered permission rules with Allow, Ask and Deny marked, shadowing hints, a request tester and each agent's effective list; named collections (providers, MCP servers, commands); unions and lists of objects; whole-file JSON |
| MCP | Status of each server, Connect, Reconnect and Disconnect for the running server |
| Saving | A pending-changes bar (count, target file, errors, warnings, overridden changes, when each applies); a read-only diff preview; minimal edits that keep comments, formatting, unknown settings and credentials; refusal of stale, invalid or foreign-file edits; history with conflict-checked rollback |
| Diagnostics | Parse errors, ignored and invalid settings, unknown settings, shadowed rules, unavailable models and variants, missing default agent, unknown shell, plain credentials in project files |
| Packaging | One dependency (`jsonc-parser`), optional SDK peers, a verified tarball, published from a workflow with provenance |

## Not in 1.0.0

These are known gaps, not promises.

- Dragging to reorder lists and permission rules (they reorder with buttons that work from the keyboard).
- Dedicated editors for skills, commands and plugins (they use the generic form).
- Per-model availability in the catalogue beyond what the server reports.
- A small-model setting: the 2.4.5 schema has none. It will appear when the server's schema has it.
- Agent and command files (`.opencode/agent/*.md`, `command/*.md`) beside the JSON configuration.
- Import and export of a scope, and copying a setting between scopes.
- A check, on each new server version, that lists settings that changed since the schema last seen.
- Opening another plugin's settings page from this one, and back. The plugin SDK offers no way to do it; see
  [Interoperability](interoperability.md).
- Checks on macOS and Linux Desktop, other OpenCode versions, a screen reader, and next to plugins other than Wide
  Mode that restyle Settings.
- Opting in to Wide Mode (`data-wide-mode`). The page lays out well when widened (see
  [Interoperability](interoperability.md#wide-mode)); whether it should widen by default is the owner's decision.
- Descriptions for settings a newer OpenCode adds. The server's own description is shown when it publishes one;
  otherwise a new setting shows its name only until the table is extended.

# How OpenCode 2.4.5 reads and combines configuration

This is the model the configurator relies on. It was read from the OpenCode 2.4.5 server bundle and checked
against a headless 2.4.5 server in an isolated profile (see [qualification.md](qualification.md)). Anything marked
*unverified* is an assumption the page states to the user.

## Documents, in reading order

The server keeps every document it reads, lowest precedence first. `GET /api/config?location[directory]=…` returns
that list, each document as the server decoded it.

| # | Document | Configurator layer | Editable here |
| --- | --- | --- | --- |
| 1 | Managed policies (`policies` from the managed system file, read first) | `managed` | No |
| 2 | Integration (well-known) documents | `integration` | No |
| 3 | Global `opencode.json`, then global `opencode.jsonc` | `global` | Yes |
| 4 | `$OPENCODE_CONFIG` | `explicit` | Yes |
| 5 | Project `opencode.json` / `opencode.jsonc`, outermost folder first, `.json` before `.jsonc` | `project` | Yes |
| 6 | Project `.opencode/opencode.json(c)`, outermost first | `project-dir` | Yes |
| 7 | `$OPENCODE_CONFIG_CONTENT` | `environment` | No |
| 8 | Managed system files (`C:\ProgramData\opencode` on Windows) | `managed` | No |

The project walk stops at the Git root. When both `opencode.json` and `opencode.jsonc` exist in one folder, both
are read and `.jsonc` comes second. OpenCode's own `Config.update` writes to the last existing of
`[opencode.json, opencode.jsonc]`, or creates `opencode.jsonc`; the configurator proposes the same file by default.

The global folder is the first `directory` entry the server lists outside the managed folder; `service.json` lives
there too.

## How sections are combined

The server never builds one merged document. Each subsystem reads the list and combines its own section.

| Setting | Rule | Verified |
| --- | --- | --- |
| `permissions`, `plugins`, `watcher.ignore` | Lists joined in reading order | Yes |
| `instructions`, `skills` | Lists joined, each distinct item once | Yes |
| `model`, `default_agent`, `websearch` | The last document that sets it wins | Yes |
| `experimental` | The last document with an `experimental` object wins **whole**; earlier flags are dropped | Yes |
| `compaction`, `mcp.timeout` | Field by field | Yes |
| `agents` | Per agent, per field; `request.headers`/`body` by key; `permissions` appended; `disabled` removes the agent | Yes |
| `mcp.servers`, `commands`, `references` | Replaced per name | Yes |
| `shell`, `snapshots`, `warming`, `automations`, `timezone` | The last document that sets it wins | Yes |
| `tool_output` | The last document that sets it wins **whole**: a later `{ "max_lines": … }` drops an earlier `max_bytes` | Yes |
| `worktree`, `media.image` | Field by field | Yes |
| `formatter` | Per formatter, field by field, `environment` by key; `true` or `false` in a later document replaces every earlier formatter setting | Yes |
| `providers` | Per provider, field by field (`compatibility`, `settings`, `body` merged, `headers` by key); `models` per model the same way, `limit` field by field. Managed system files are not read for providers | Yes |
| `policies` | Lists joined, later documents' policies first, so when two conflict the earliest document's (a managed policy's) wins | Yes |
| `share`, `username`, `enterprise`, `update`, `lsp` | Not combined by the server's configuration code (clients read them); assumed "last document wins" | No |
| Anything a newer server adds | Assumed "last document wins" | No |

Read from the 2.4.5 bundle's configuration plugins (`opencode.config.*`): most sections call one helper that returns
the value from the last document that sets the key; `formatter`, `providers`, `media`, `compaction`, `mcp` and
`worktree` walk the documents in order and apply each one's fields.

The table lives in code as `src/core/merge.ts` (`RULES`), and the page's provenance tags come from it.

## Permissions

A rule list is checked in order and the **last** matching rule decides; with no match the answer is `ask`. Patterns:
`*` matches any run of characters, `?` one character, a trailing ` *` is optional (`git *` matches `git`), back
slashes are treated as `/`, and matching ignores case. An agent's effective list is: built-in rules, then every
document's top-level `permissions` in reading order, then the agent's own rules, then built-in restrictions.
`GET /api/agent` returns each agent's whole list, which the tester uses.

## Invalid settings

The server drops a value it cannot decode and logs only "skipped malformed recognized value". The configurator
finds these by comparing each file's own text with the server's decoded copy of it: what the file has and the
server's copy lacks was ignored. Validation against the schema then says why.

## When a change applies

| Change | Applies | Evidence |
| --- | --- | --- |
| Any configuration document | Within a few seconds: files are watched; `config.updated`, then `agent.updated`, `model.updated` and others follow | Isolated server: the save was visible in `/api/config` after 253 ms and in `/api/agent` after 254 ms |
| `plugins` | The server reloads its plugins; a plugin's Desktop part loads only when Desktop is relaunched | Bundle reading; Desktop relaunch not yet measured |
| `service.json` | After `opencode service restart` | Read once when the background service starts |

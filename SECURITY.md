# Security

## Reporting a problem

Please do not put details of a vulnerability in a public issue. Use GitHub's private vulnerability reporting for this
repository (the Security tab) if it is offered; otherwise open an issue that asks for a private channel and says
nothing more than that.

## What the Configurator does and does not do

- **It writes only files OpenCode reads.** A save names a file, and the main process writes it only when the running
  server lists it for that scope (or, for a file that does not exist yet, would read it): the global `opencode.json`
  or `opencode.jsonc`, `service.json`, a project's `opencode.json(c)` or `.opencode/opencode.json(c)`, or the
  `$OPENCODE_CONFIG` file. The path written is the one the server named, never the spelling the window sent.
  Managed (administrator) files and `$OPENCODE_CONFIG_CONTENT` are read-only. A project must be one the server knows.
- **A save changes only the settings you changed.** Comments, formatting, settings the page does not show and
  credentials stay as written. A file that does not parse is never treated as empty; a file that changed since it was
  read, or that is not an ordinary file, is refused. The write goes to a new file beside the target (unpredictable
  name, created exclusively, never following a link at that name), then replaces the target only if the target is
  still exactly as it was read. A symbolic link is written through, so the link survives.
- **Credentials stay in the main process.** Values under credential-like names (password, token, secret, API key,
  authorisation, cookie and similar), anything the schema declares write-only, and the values of `env`, `environment`
  and `headers` are masked before they reach the window and put back on save. The preview diff is redacted with every
  credential in the file, including one just typed. The model catalogue copies descriptive fields only (limits,
  prices, capabilities, variants, status): the settings, headers and bodies the server returns with a model never
  leave the main process. The history records setting paths and non-credential values only, and a credential change
  cannot be rolled back.
- **It makes no network requests of its own.** The main process talks only to the OpenCode server Desktop is running,
  with the endpoint and credentials Desktop supplies. The only calls that change the server are Connect and
  Disconnect for an MCP server the server lists; they change its running state and write no file. The window loads
  no remote content, and renders every value as text, never as HTML. A setting's documentation button asks Desktop
  to open a fixed `https://opencode.ai/docs/` address in the system browser; nothing from the configuration is put
  in that address.
- **It runs no commands and loads no code.** It does not install, update or remove plugins, start processes or use
  the shell.
- **It ships one dependency**, `jsonc-parser`. `@opencode/plugin` and `effect` are optional peers that OpenCode
  supplies, so an install brings no SDK dependency tree.
- **It is published from a workflow, not a laptop.** The release workflow builds on Linux from the lockfile with no
  install scripts, checks the committed bundle is reproduced byte for byte, audits dependencies, verifies the package
  contents, and publishes that exact file with a short-lived npm trusted-publishing token and provenance. Every GitHub
  Action is pinned to a commit.

The review behind these statements, and what it found and fixed, is in the
[qualification record](docs/qualification.md#security-audit-for-100).

## Known limits

- **Credentials the page cannot recognise.** Masking follows names and the schema. A secret inside a free-text value,
  such as a token in a URL's query string or in a command-line argument, is shown as written, appears in the preview
  diff and is kept in history. Keep such secrets in a credential-named setting or an environment variable.
- **The main process trusts its window's requests only as far as the checks above.** The window can ask for a
  snapshot of any directory the server will read (credentials masked) and can name the file it wants to save, but a
  save is refused unless the server lists that file for that scope.
- **A symbolic link is followed.** If a configuration file is a link, a save writes the file it points to, as OpenCode's
  own configuration writes do.
- **Server text is shown as is.** An MCP server's error text comes from the server and is shown in the page and in the
  log's error field, and may name a path or address.
- **Actions are pinned by commit, not signed.** The pinned workflow actions are third-party code that runs in the
  release build, with read-only repository rights until the final publish job, which runs none of this repository's
  code.
- **Platforms.** Qualified on Windows 11 with OpenCode Desktop 2.4.5; the build, tests and package were also run on
  Linux. macOS, other OpenCode versions and screen readers were not tested.

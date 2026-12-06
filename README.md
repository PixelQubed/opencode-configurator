# OpenCode Configurator

A graphical editor for OpenCode's whole configuration, as a Settings page in OpenCode Desktop. It covers what the
native Settings screens do not: agents and reasoning variants, providers and models, ordered permission rules, MCP
servers, skills and commands, compaction and context limits, the shell and background service, and the
experimental flags the server supports.

> Status: M2, development only (`0.1.0-dev.0`, private). Not published.

## What it does

- **Builds its controls from the running server's own schema**, so the page matches the OpenCode version in use.
- **Shows where every value comes from**: Default, Not configured, Configured, Inherited, Overridden or Modified.
  Click a tag to see every file's part, the rule that combines them and a way to the originating file. The value in
  effect is computed from the files (the server reports none) and marked assumed where the rule is unconfirmed.
- **Finds any setting**: a compact toolbar (scope, file, search) searches names, keys and descriptions across every
  tab and takes you to the setting.
- **Keeps changes in view**: a bar counts unsaved changes, names where they will be saved, lists errors, warnings,
  changes a later file overrides and when each applies, with Discard, Preview diff and Review and save.
- **Edits global and project scopes**, in any file the server reads for that scope.
- **Never rewrites a file**: only the settings you change are edited. Comments, formatting, settings it does not
  know and credentials stay as they are. Credentials are never shown or recorded.
- **Previews every save** as a diff with when it applies (live, Desktop relaunch, or service restart), refuses
  stale or invalid edits, and keeps a history you can roll back.
- **Shows what the server knows**: its model catalogue with limits, prices and capabilities, each MCP server's
  connection status with Connect and Disconnect, and each agent's permission rules including unsaved edits.
- **Diagnoses without changing anything**: settings the server ignores, invalid values, shadowed permission rules,
  unavailable models and variants.

## Requirements

OpenCode Desktop 2.4.5 or later. It does not need OpenCode Extension Manager.

## Development

```powershell
npm install
npm run check      # TypeScript, Bun tests, Vite build
```

Add the checkout to an **isolated** profile's configuration as `"plugins": ["file:///<path to this checkout>"]`.

## Documentation

- [Roadmap](docs/roadmap.md)
- [Architecture](docs/architecture.md)
- [How OpenCode reads configuration](docs/precedence.md)
- [Qualification](docs/qualification.md)
- [Shared infrastructure proposals](docs/shared-infrastructure.md)

## Licence

MIT. Portions come from OpenCode Extension Manager; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

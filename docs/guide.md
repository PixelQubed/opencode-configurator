# Using the Configurator

OpenCode keeps its settings in `opencode.json` and `opencode.jsonc` files: one set for all your projects, and more
in each project. OpenCode Desktop's own Settings screens cover only some of these settings. The rest (agents and
their reasoning variants, providers, ordered permission rules, MCP servers, compaction, the shell, the background
service and the experimental flags) are left to a text editor and the reference pages.

The Configurator adds a **Configuration** page to Desktop's Settings (OpenCode Desktop 2.4.5 or later) that edits
all of it. Every setting has a plain description, an example of a typical value, and a link to its page in the
OpenCode documentation. The page shows which file each value comes from, previews every save as a diff, and keeps a
history you can roll back. Editing by hand stops being the easier way.

| Every setting described, with where its value comes from | Search across every tab |
| --- | --- |
| ![The General tab with the tooltip of the Share setting: its key, Configured, and why](screenshots/overview.jpg) | ![Search results for "compaction" with names, keys, tabs and descriptions](screenshots/search.jpg) |

## What it does

- **Builds its controls from the running server's own schema.** The page matches the OpenCode version in use and
  offers only settings the server knows. Lists, named collections (agents, providers, MCP servers, commands) and
  choices each get a fitting control.
- **Explains every setting.** Each one has a description in plain words, an example for typed fields (also shown as
  the field's placeholder), and a button that opens its section of the OpenCode documentation. The server's schema
  drops almost all of OpenCode's own descriptions, so the page carries them for 2.4.5; a description the server does
  publish always wins.
- **Shows where every value comes from.** Hover a setting's title to see its key in the file and its state: Default,
  Not configured, Configured, Inherited, Overridden or Modified. Click the title for every file's part, the rule that
  combines them, the value in effect and a way to the file it comes from. The server reports no combined value, so
  the value in effect is computed from the files and marked assumed where the rule is unconfirmed.
- **Finds any setting.** A compact toolbar (scope, file, search) searches names, keys and descriptions across every
  tab and takes you to the setting.
- **Keeps changes in view.** One bar counts unsaved changes, names the file they will be saved to, lists errors,
  warnings and changes a later file overrides, and says when each applies. Discard, Preview diff and Review and save
  are separate actions.
- **Edits global and project scopes**, in any file the server reads for that scope, including files that do not
  exist yet, and `service.json` for the background service.
- **Never rewrites a file.** Only the settings you change are edited. Comments, formatting, settings it does not know
  and credentials stay as they are. Credentials are never shown or recorded.
- **Previews every save** as a diff with when it applies (live, Desktop relaunch, or service restart), refuses stale
  or invalid edits, and keeps a history you can roll back.
- **Knows what the server knows.** The model catalogue is a table of every model the server can use, with provider,
  limits, prices and what it supports; choose a row to make it the default, or a pill to use one of its reasoning
  variants. Each MCP server shows its connection status with Connect and Disconnect, and each agent shows its
  effective permission rules, including unsaved edits.
- **Diagnoses without changing anything:** settings the server ignores, invalid values, shadowed permission rules,
  and unavailable models and variants.

| Review before saving | The exact change to the file |
| --- | --- |
| ![A modified setting and the unsaved-changes bar with Discard, Preview diff and Review and save](screenshots/pending.jpg) | ![The diff preview: one setting added, every comment and rule kept](screenshots/diff.jpg) |

| The model catalogue | Agents |
| --- | --- |
| ![The model catalogue as a table with provider, limits, price, capabilities and variant pills](screenshots/models.jpg) | ![An agent entry: model, description and mode first, the rest folded](screenshots/agents.jpg) |

| Permission rules | Where a value comes from |
| --- | --- |
| ![Ordered permission rules with Allow, Ask and Deny marked and counted](screenshots/permissions.jpg) | ![The inspection of the Share setting: state, value in effect and the rule that combines files](screenshots/provenance.jpg) |

It follows the app's light and dark themes, works from the keyboard, stops its animations under reduced motion, and
adapts to the width of the page rather than the window.

## Using it

Open **Settings → Configuration**, or run **Open configuration editor** from the command palette.

- **Scope and file** at the top choose what you edit: global settings or a project, and which of the files OpenCode
  reads for it. The menu beside the file name copies its path or shows it in the file manager.
- **Tabs**: General, Models, Agents, Permissions, Extensions (MCP servers, skills, commands, plugins), Files,
  Diagnostics and History.
- **Search** finds a setting by name, key or description from any tab.
- **A setting's title** shows its key and where its value comes from when you hover it; click it for the full story.
  The **?** beside it opens the OpenCode documentation for that setting.
- **Named entries** such as an agent open to the settings they set (model, description, mode, permissions);
  everything else is under **More settings**.
- **Review and save** opens the diff and says when each change takes effect. **Discard** drops every unsaved change.
- **History** lists saves per file; **Roll back** restores the values a save replaced, if nothing has changed them
  since.

## Safety model

- **A save writes only files the server reads**, at the path the server named, only the settings you changed, and only
  if the file is still as it was read. A file that does not parse is never treated as empty.
- **Credentials stay in the main process.** They are masked in the window, redacted from every diff, and never
  recorded in history. Connect and Disconnect change the server's running state and write no file.
- **No network requests, no commands.** The plugin talks only to the OpenCode server Desktop runs, runs nothing and
  loads no remote content. A documentation button opens an opencode.ai page in your browser.
- **One dependency.** It ships `jsonc-parser`; OpenCode supplies `@opencode/plugin` and `effect`.
- See [SECURITY.md](../SECURITY.md) for the boundary, the known limits and how to report a problem.

# Using the Configurator

OpenCode keeps its settings in `opencode.json` and `opencode.jsonc` files: one set for all your projects, and more
in each project. OpenCode Desktop's own Settings screens cover only some of these settings. The rest (agents and
their reasoning variants, providers, ordered permission rules, MCP servers, compaction, the shell, the background
service and the experimental flags) are left to a text editor and the reference pages.

## Terminal Settings

Run `/settings` or choose **Open settings** in the command palette. Configurator opens full-screen.
You can still use `/configurator`. Press **N** or run `/native-settings` for the original OpenCode
controls. Disabling Configurator restores the original `/settings` command automatically.

The first row of tabs contains OpenCode and
participating plugins. The second row contains sections for the selected page. Click any tab or scroll
over a row to change tabs. Narrow terminals keep the active tab visible.

| Key | Action |
| --- | --- |
| Tab or Shift+Tab | Switch pages and return to the last section visited on each page |
| Left or Right | Switch sections |
| Home or End | Jump to the first or last section |
| Up or Down | Move between settings or choices |
| / | Search all pages |
| N | Open Native Settings outside search or editing |
| Enter | Select, edit or apply |
| R | Reset the selected setting immediately |
| Shift+R | Review a reset of the whole section, including filtered settings |
| Esc | Cancel an edit, clear a filter or return to the previous screen with your draft intact |

A star marks a value that differs from the default. Click a switch or press Enter to toggle it.
For a list, select a value to save it. Text and number fields open a separate prompt. Submit once
to save. Group resets, file restoration and actions marked for review ask for confirmation.

Choose **Theme** to open OpenCode’s searchable list of installed themes over the settings page.
Move through the list to preview colours. Select a theme to keep it, or press Esc to return to the
previous theme. OpenCode writes previews to the local profile and restores the previous selection
on cancellation. Your settings filter stays in place.

On OpenCode 2.4.5 and 2.5.1 the OpenCode page covers **Appearance**, **Input**, **Session** and
**Session Tabs**. Changes save directly to this terminal’s local `cli.json`,
including when connected to another server. The help distinguishes the saved value from the inferred
effective one. A launch override can take precedence. Some changes may require reopening the terminal.
**Local Terminal Profile** lets you refresh after another edit and restore the immediately preceding file
when an existing file was changed and still matches the last save. This undo lasts for the current plugin
instance. Resetting a field removes its saved override.

Plugin changes apply through the plugin that owns them. **Status Bar** and **Wide Mode** save immediately
and keep their own menus available when Configurator is absent. See the
[terminal contribution contract](tui-settings.md) for integration details.

## Your first Desktop edit

1. Open **Settings → Configuration** in Desktop 2.4.5 or later, or run **Open configuration editor** from the command palette.
2. Select **Global** for a change across projects or choose a project. Check the file shown beside the scope.
3. Search for a setting such as `compaction`. Select a title to inspect the contributing files and the value in effect.
   If a later file overrides this one, check the [configuration order](precedence.md) before editing.
4. Change a value and choose **Preview diff**. Check the path and the changed lines. **Discard** clears all unsaved edits.
5. Choose **Review and save** to confirm. Check when the change applies. Some settings need a Desktop relaunch or a service restart.
6. To undo a save, open **History** for the same file. **Roll back** can restore the previous values if they have not changed since.
   Credential changes are excluded.

![The General tab with the tooltip of the Share setting: its key, Configured, and why](screenshots/overview.jpg)

![Search results for "compaction" with names, keys, tabs and descriptions](screenshots/search.jpg)

## What it does

- **Builds its controls from the running server's own schema.** The page matches the OpenCode version in use and
  offers only settings the server knows. Lists, named collections (agents, providers, MCP servers, commands) and
  choices each get a fitting control.
- **Explains every setting.** Each one has a description in plain words, an example for typed fields (also shown as
  the field's placeholder), and a documentation link where one is available. The server's schema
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
- **Preserves the rest of the file.** Comments, formatting, unknown settings and unchanged credentials stay in place.
- **Previews every save** as a diff with when it applies (live, Desktop relaunch, or service restart), refuses stale
  or invalid edits, and keeps a history you can roll back.
- **Knows what the server knows.** The model catalogue is a table of every model the server can use, with provider,
  limits, prices and what it supports; choose a row to make it the default, or a pill to use one of its reasoning
  variants. Each MCP server shows its connection status with Connect and Disconnect, and each agent shows its
  effective permission rules, including unsaved edits.
- **Diagnoses without changing anything:** settings the server ignores, invalid values, shadowed permission rules,
  and unavailable models and variants.

![A modified setting and the unsaved-changes bar with Discard, Preview diff and Review and save](screenshots/pending.jpg)

![The diff preview: one setting added, every comment and rule kept](screenshots/diff.jpg)

![The model catalogue as a table with provider, limits, price, capabilities and variant pills](screenshots/models.jpg)

![An agent entry: model, description and mode first, the rest folded](screenshots/agents.jpg)

![Ordered permission rules with Allow, Ask and Deny marked and counted](screenshots/permissions.jpg)

![The inspection of the Share setting: state, value in effect and the rule that combines files](screenshots/provenance.jpg)

The page uses Desktop’s theme colours, supports keyboard navigation and respects reduced motion.
See the [qualification record](qualification.md) for the extent of accessibility testing.

## Using it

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
- **Recognised secrets are masked.** Configurator uses field names and the schema to hide credential values and
  exclude them from history. Free text such as a URL or command argument can still expose a token in the editor,
  diff or history. Check these fields before sharing a screenshot.
- **Connect** and **Disconnect** change the MCP server’s running state immediately without writing a file.
- **No network requests, no commands.** The plugin talks only to the OpenCode server Desktop runs, runs nothing and
  loads no remote content. A documentation button opens an opencode.ai page in your browser.
- **One dependency.** It ships `jsonc-parser`; OpenCode supplies `@opencode/plugin` and `effect`.
- See [SECURITY.md](../SECURITY.md) for the boundary, the known limits and how to report a problem.

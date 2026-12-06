# Changelog

## Unreleased — UX refinement

- Compact toolbar: scope, the file being edited by name (full path in a tooltip; copy path, show in folder and open
  file from a menu where the host supports them) and a search box.
- Search across every tab by readable name, raw key or the schema's description; choosing a result opens its tab
  and group, scrolls to the setting, focuses it and briefly highlights it (a static highlight under reduced
  motion). Only what the server's schema states is searched.

- Provenance tags name the state plainly: Default (the server's schema states a default), Not configured (it states
  none), Configured, Inherited, Overridden, Modified (changed here, unsaved), and for lists and later files Adds and
  Set later. A tag opens an inspection: every file in precedence order with what it contributes, why the value in
  effect is in effect, the schema default, and Edit this file or Show in folder for the originating file.
- The value in effect is computed from the files by the server's merge rule; the server reports no combined value, so
  the inspection says so, and where the rule was not confirmed the value is marked assumed.

- Pending-changes bar: the number of unsaved changes and where they would be saved (scope and file); validation
  errors and warnings, each with a button to the setting; changes a later file overrides (they would not take effect);
  and when each change applies (live, Desktop relaunch, service restart). Discard, Preview diff (read-only) and
  Review and save are separate actions.

## Unreleased — M2

- Model catalogue with the server's limits, prices, capabilities and variants; the same facts under the model
  picker and in provider model entries.
- MCP server status, with Connect, Reconnect and Disconnect for the running server.
- Each agent's effective permission rules include unsaved changes; the request tester uses them.
- Comments stay with list items that are removed or reordered; lists are reordered item by item.
- Merge rules verified for the remaining settings the server combines.
- Fixes: entries and rows stay open, and keep keyboard focus, while being edited; the variant select shows
  "Default variant" rather than a blank value.
- The page follows the native settings look: eight tabs on one line, headed sections within each tab, native row
  and list spacing, and nested rows no longer stretched to full width.

## Unreleased — M1

- Configuration settings page generated from the server's schema, with global and project scopes.
- Provenance for every setting across the files the server reads.
- Model picker with reasoning variants; ordered permission rules with shadowing hints, the joined list and a
  tester; named collections, unions and lists of objects; whole-file JSON editor.
- Minimal, previewed saves that keep comments, formatting, unknown settings and credentials; list items are
  appended, removed or replaced individually, and removed settings take nothing else with them, so a rollback
  gives back the file as it was.
- History of saves with conflict-checked rollback; credentials are never recorded.
- Read-only diagnostics.
- `service.json` editing for the background service.

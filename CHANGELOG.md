# Changelog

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

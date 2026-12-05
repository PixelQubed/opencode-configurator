# Changelog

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

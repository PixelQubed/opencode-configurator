# Development

```powershell
npm install
npm run check      # TypeScript, Bun tests, Vite build
```

The GUI bundle `dist/gui-experimental.cjs` is committed and published as built; a Linux build must reproduce it byte
for byte. To try a checkout, add `"file:///<path to this checkout>"` to the `plugins` list of an **isolated**
OpenCode profile's configuration, not your everyday one.

See also the [architecture](architecture.md), [qualification record](qualification.md), [release process](release.md),
[roadmap and known gaps](roadmap.md) and [shared code and open questions](shared-infrastructure.md).

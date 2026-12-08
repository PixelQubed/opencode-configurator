# Installation, upgrade and removal

The package is `@pixelqubed/opencode-configurator`. It needs OpenCode Desktop 2.4.5 or later. The plugin's runtime id
is `configurator`, whichever route installed it.

Every route ends with one entry in the `plugins` list of the global `opencode.json` (or `opencode.jsonc`), in
`$OPENCODE_CONFIG_DIR` when that is set, otherwise `~/.config/opencode` (`%USERPROFILE%\.config\opencode` on Windows,
or `$XDG_CONFIG_HOME/opencode`). The background server reloads plugins by itself; the Desktop part loads when Desktop
is restarted.

## Install

### A. From npm

```powershell
opencode plugin add @pixelqubed/opencode-configurator@1.0.0
```

The command installs the package and writes the entry. Naming the exact version keeps it pinned, so the plugin
changes only when you change it. Without a version, as in the README, it installs the current release.

### B. From a release tarball

Each GitHub release has `pixelqubed-opencode-configurator-<version>.tgz` and its `.sha256`.

1. Check the hash. The two values must match:

   ```powershell
   (Get-FileHash .\pixelqubed-opencode-configurator-1.0.0.tgz -Algorithm SHA256).Hash.ToLower()
   ```

   ```powershell
   Get-Content .\pixelqubed-opencode-configurator-1.0.0.tgz.sha256
   ```

2. Install it into a folder of its own. Create a folder such as `~/opencode-plugins/configurator-1.0.0`, copy the
   tarball into it, add a `package.json` containing
   `{ "private": true, "dependencies": { "@pixelqubed/opencode-configurator": "file:./pixelqubed-opencode-configurator-1.0.0.tgz" } }`,
   and run:

   ```powershell
   npm install --ignore-scripts --no-audit --no-fund --omit=dev
   ```

   This installs the plugin and its one dependency, `jsonc-parser`. OpenCode supplies `@opencode/plugin` and `effect`
   itself, so they are optional peers and are not installed beside the plugin. No install scripts run.

3. Add the plugin's folder to `plugins` as a `file:` URL, for example
   `"file:///C:/Users/<you>/opencode-plugins/configurator-1.0.0/node_modules/@pixelqubed/opencode-configurator"`, and
   restart Desktop.

### C. From a checkout

```powershell
git clone https://github.com/PixelQubed/opencode-configurator.git
```

Add the folder (`"file:///C:/path/to/opencode-configurator"`) to `plugins` and restart Desktop. The GUI bundle is
tracked in Git, so no build is needed. Run `npm install` and `npm run check` only to develop.

## Check that it works

Open **Settings**. A **Configuration** page is in the list, and the command palette has **Open configuration
editor**. The page reads the running server's schema, so its first load takes a moment. If the page says the server is
not running, wait for Desktop to finish starting.

## Upgrade

Install the new version the same way and restart Desktop. The plugin keeps nothing between versions except its
history of saves, which Desktop stores for it; saves from older versions stay listed. A rollback is offered only while
every setting it would restore still holds the value that save wrote.

## Roll back to an earlier version

Install the earlier version by its exact number (`opencode plugin add @pixelqubed/opencode-configurator@<version>`) or
point the `file:` entry at the earlier folder, and restart Desktop.

## Remove

Delete the plugin's entry from `plugins` and restart Desktop. The plugin never changes your configuration files
except when you save in it, so nothing needs undoing; the stored history can be ignored.

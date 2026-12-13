# Installation, upgrade and removal

The package `@pixelqubed/opencode-configurator` includes the Desktop and TUI plugins. Native terminal
support starts with 1.1.0. The runtime ID is `configurator`. On Windows, the terminal was tested
on OpenCode 2.4.5 and 2.5.1. Desktop requires 2.4.5 or later. You can use either interface independently.

Keep one entry in the `plugins` list of the global `opencode.json` or `opencode.jsonc`. Look in
`$OPENCODE_CONFIG_DIR` if set, otherwise `~/.config/opencode` (`%USERPROFILE%\.config\opencode` on
Windows, or `$XDG_CONFIG_HOME/opencode`). Restart the client you use after changing the entry.

## Install

### A. From npm

```powershell
opencode plugin add @pixelqubed/opencode-configurator
```

To pin a release, check `npm view @pixelqubed/opencode-configurator version` and append
`@<version>` to the package name. Replace an older pin if you want to use the terminal menu.

### B. From an npm tarball

In a new folder, fetch the current release and install it locally. To use a specific version, set
`$version` to that version instead. npm checks the download against the registry integrity value.

```powershell
$version = (npm view @pixelqubed/opencode-configurator version).Trim()
$archive = npm pack "@pixelqubed/opencode-configurator@$version" --ignore-scripts --silent
if ($LASTEXITCODE -ne 0) { throw "Package download failed" }
npm install --prefix . --ignore-scripts --no-audit --no-fund --omit=dev "./$archive"
```

Add the installed package directory to `plugins` as a `file:` URL. For example, if you ran these
commands in `C:\OpenCodePlugins\configurator`, use
`"file:///C:/OpenCodePlugins/configurator/node_modules/@pixelqubed/opencode-configurator"`.

### C. From a checkout

```powershell
git clone https://github.com/PixelQubed/opencode-configurator.git
```

Add the folder (`"file:///C:/path/to/opencode-configurator"`) to `plugins` and restart OpenCode. The GUI bundle is
tracked in Git, so no build is needed. Run `npm install` and `npm run check` only to develop.

## Check that it works

In the terminal, run `/settings`. Look for the **OpenCode** tab and **Appearance** section. Press N
for the original menu. See [Terminal Settings](guide.md) for keyboard controls and plugin tabs.

On Desktop, open **Settings**. A **Configuration** page is in the list, and the command palette has **Open configuration
editor**. The page reads the running server's schema, so its first load takes a moment. If the page says the server is
not running, wait for Desktop to finish starting.

## Upgrade

Install the new version the same way and restart OpenCode. The terminal editor saves local settings in
`cli.json`. Participating plugins keep their own settings. Desktop retains the history of saves and
offers a rollback only while each affected setting still holds the saved value.

## Roll back to an earlier version

Install the earlier version by its exact number (`opencode plugin add @pixelqubed/opencode-configurator@<version>`) or
point the `file:` entry at the earlier folder, and restart OpenCode.

## Remove

Delete the plugin's entry from `plugins` and restart OpenCode. The original `/settings` command returns.
Existing settings stay in place, including saved terminal preferences.

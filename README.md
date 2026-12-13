![OpenCode Configurator: every setting, where it comes from, and a diff before you save.](https://raw.githubusercontent.com/PixelQubed/.github/main/branding/assets/opencode-configurator/banner.svg)

[![npm](https://img.shields.io/npm/v/@pixelqubed/opencode-configurator?style=flat-square&label=npm&color=46A8F0)](https://www.npmjs.com/package/@pixelqubed/opencode-configurator)
![OpenCode Desktop 2.4.5 or later](https://img.shields.io/badge/OpenCode%20Desktop-2.4.5%2B-3B3350?style=flat-square)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-3B3350?style=flat-square)](https://github.com/PixelQubed/opencode-configurator/blob/main/LICENSE)
[![Buy me a brew](https://img.shields.io/badge/Buy%20me%20a%20brew-FF5E5B?style=flat-square&logo=ko-fi&logoColor=white)](https://ko-fi.com/pixelqubed)

**Configurator brings full-screen settings to the OpenCode terminal.** Open `/settings` to search
terminal preferences and switch plugin tabs. On **OpenCode Desktop 2.4.5 or later**, edit global and project configuration in **Settings → Configuration**.

- **In the TUI**, preview themes, edit individual settings and reset a field or section.
- **Switch plugin tabs** to preview Status Bar or adjust Wide Mode when installed.
- **On Desktop**, find agents, providers, permissions, MCP servers and compaction settings.
- **Trace a value** to the file that sets it and see which other files override it.
- **Preview the diff** before saving. Comments and formatting outside your edits stay intact.
- **Review history**, roll back eligible changes, check diagnostics and compare models.

![The Configuration page: scope, file and search at the top, tabs for each area, and a setting's tooltip saying where its value comes from](https://raw.githubusercontent.com/PixelQubed/opencode-configurator/main/docs/screenshots/hero.jpg)

![Configurator in the TUI with the Appearance tab, theme selector and current and default values](https://raw.githubusercontent.com/PixelQubed/opencode-configurator/main/docs/screenshots/terminal.png)

*OpenCode 2.5.1 on Windows. The Status Bar and Wide Mode tabs appear when those plugins are active.*

## Install

```powershell
opencode plugin add @pixelqubed/opencode-configurator
```

Restart OpenCode. In the terminal, enter `/settings`, choose **Theme** and press Enter to preview a theme.
Press Esc to cancel or Enter to keep it. Press **N** outside search for OpenCode’s original settings.

On Desktop, open **Settings → Configuration**. Choose a scope and file, then search for a setting.
See [Installation](https://github.com/PixelQubed/opencode-configurator/blob/main/docs/install.md) for upgrades and removal.

## Compatibility and limits

- **Desktop checks for file changes before saving.** It runs no commands and uses OpenCode’s server for requests. **Connect** and **Disconnect** change MCP server state.
- **Duplicate keys** can block an edit. Remove duplicates in a text editor and reopen the file.
- **Credentials are masked by name and schema.** Free-text secrets, including tokens in URLs, remain visible in history. Credential changes cannot be rolled back.
- **Terminal settings** save in local `cli.json`. Plugins own their preferences. History and rollback are Desktop features.
- **Tested on Windows** with OpenCode TUI and Desktop 2.4.5 and 2.5.1. Linux checks cover builds and tests. The Desktop API is experimental. Linux and macOS interfaces and screen readers remain unverified.
- **Effective values are calculated from the files.** An **Assumed** label means the merge rule is unconfirmed.

See [security and reporting](https://github.com/PixelQubed/opencode-configurator/blob/main/SECURITY.md).

## Documentation

- [Using the Configurator](https://github.com/PixelQubed/opencode-configurator/blob/main/docs/guide.md): terminal controls and Desktop edits.
- [How OpenCode reads configuration](https://github.com/PixelQubed/opencode-configurator/blob/main/docs/precedence.md): which file wins.
- [Interoperability](https://github.com/PixelQubed/opencode-configurator/blob/main/docs/interoperability.md): plugin integration.
- [Development](https://github.com/PixelQubed/opencode-configurator/blob/main/docs/development.md): building, testing, architecture and releases.
- [Changelog](https://github.com/PixelQubed/opencode-configurator/blob/main/CHANGELOG.md): release notes.

<!-- pixelqubed:more (generated from PixelQubed/.github branding/products.json; do not edit by hand) -->
![](https://raw.githubusercontent.com/PixelQubed/.github/main/branding/assets/opencode-configurator/divider.svg)

## More from PixelQubed

[![Extension Manager for OpenCode: find and manage plugins](https://raw.githubusercontent.com/PixelQubed/.github/main/branding/assets/opencode-extension-manager/card.svg)](https://github.com/PixelQubed/opencode-extension-manager)
[![Wide Mode for OpenCode: use your whole screen width](https://raw.githubusercontent.com/PixelQubed/.github/main/branding/assets/opencode-wide-mode/card.svg)](https://github.com/PixelQubed/opencode-wide-mode)
[![Status Bar for OpenCode: allowances, context, branch](https://raw.githubusercontent.com/PixelQubed/.github/main/branding/assets/opencode-status-bar/card.svg)](https://github.com/PixelQubed/opencode-status-bar)
<!-- /pixelqubed:more -->

## Support

If you've found this project useful and fancy buying me a brew, you can support my work on Ko-fi. Contributions are
always appreciated, but never expected. ☕

[Buy me a brew](https://ko-fi.com/pixelqubed)

## Licence

MIT, see [LICENSE](https://github.com/PixelQubed/opencode-configurator/blob/main/LICENSE). Portions come from OpenCode
Extension Manager, and the setting descriptions draw on OpenCode's own schema and documentation (MIT); see
[third-party notices](https://github.com/PixelQubed/opencode-configurator/blob/main/THIRD_PARTY_NOTICES.md).

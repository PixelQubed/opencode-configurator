![OpenCode Configurator: every setting, where it comes from, and a diff before you save.](https://raw.githubusercontent.com/PixelQubed/.github/main/branding/assets/opencode-configurator/banner.svg)

[![npm](https://img.shields.io/npm/v/@pixelqubed/opencode-configurator?style=flat-square&label=npm&color=46A8F0)](https://www.npmjs.com/package/@pixelqubed/opencode-configurator)
![OpenCode Desktop 2.4.5 or later](https://img.shields.io/badge/OpenCode%20Desktop-2.4.5%2B-3B3350?style=flat-square)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-3B3350?style=flat-square)](https://github.com/PixelQubed/opencode-configurator/blob/main/LICENSE)
[![Buy me a brew](https://img.shields.io/badge/Buy%20me%20a%20brew-FF5E5B?style=flat-square&logo=ko-fi&logoColor=white)](https://ko-fi.com/pixelqubed)

Open **Settings → Configuration** to edit global and project settings in **OpenCode Desktop 2.4.5 or later**.
Configurator was tested on Windows 11 with Desktop 2.4.5. It covers agents, providers, permission rules, MCP servers,
compaction and other settings in `opencode.json` and `opencode.jsonc`.

- **Find a setting** across tabs and check its description, examples and documentation links.
- **Trace a value** to the file that sets it and see which other files override it.
- **Preview the diff** before saving. Comments and formatting outside your edits stay intact.
- **Review history** and roll back eligible changes to a file.
- **Check diagnostics** for invalid values, ignored settings and permission rules overridden by later rules.
- **Compare models** by provider, limits, price and capabilities.

![The Configuration page: scope, file and search at the top, tabs for each area, and a setting's tooltip saying where its value comes from](https://raw.githubusercontent.com/PixelQubed/opencode-configurator/main/docs/screenshots/hero.jpg)

## Install

```powershell
opencode plugin add @pixelqubed/opencode-configurator
```

Restart Desktop and open **Settings → Configuration**. Choose the scope and file, then search for a setting.
Select its title to see which value applies. For other install routes, upgrades and removal, see [Installation](https://github.com/PixelQubed/opencode-configurator/blob/main/docs/install.md).

## Compatibility and limits

- **It writes only files OpenCode reads**, and only if the file is still as it was read. It runs no commands and makes
  no network requests of its own. It uses Desktop’s OpenCode server. **Connect** and **Disconnect** change the
  running state of an MCP server.
- **Duplicate keys can hide an edit.** If the requested value would not take effect, Configurator stops before
  writing. Remove the duplicate in a text editor and reopen the file.
- **Credentials are masked by name and schema.** A secret inside a free-text value, such as a token in a URL, is shown
  as written and can appear in history. Credential changes cannot be rolled back.
- **The Desktop plugin API is experimental.** Linux checks covered the build and tests. Desktop on Linux and macOS,
  other OpenCode versions and screen readers are untested.
- **Effective values are calculated from the files.** An **Assumed** label means the merge rule is unconfirmed.
- Works on its own, and beside Extension Manager and Wide Mode.

Read about [security, known limits and how to report a problem](https://github.com/PixelQubed/opencode-configurator/blob/main/SECURITY.md).

## Documentation

- [Using the Configurator](https://github.com/PixelQubed/opencode-configurator/blob/main/docs/guide.md): choose a file, preview changes and roll back a save.
- [How OpenCode reads configuration](https://github.com/PixelQubed/opencode-configurator/blob/main/docs/precedence.md): which file wins.
- [Interoperability](https://github.com/PixelQubed/opencode-configurator/blob/main/docs/interoperability.md): working with other plugins, including Wide Mode.
- [Development](https://github.com/PixelQubed/opencode-configurator/blob/main/docs/development.md): building, testing, architecture and releases.
- [Changelog](https://github.com/PixelQubed/opencode-configurator/blob/main/CHANGELOG.md): what changed in each version.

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

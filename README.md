![OpenCode Configurator: every setting, where it comes from, and a diff before you save.](https://raw.githubusercontent.com/PixelQubed/.github/main/branding/assets/opencode-configurator/banner.svg)

[![npm](https://img.shields.io/npm/v/@pixelqubed/opencode-configurator?style=flat-square&label=npm&color=46A8F0)](https://www.npmjs.com/package/@pixelqubed/opencode-configurator)
![OpenCode Desktop 2.4.5 or later](https://img.shields.io/badge/OpenCode%20Desktop-2.4.5%2B-3B3350?style=flat-square)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-3B3350?style=flat-square)](https://github.com/PixelQubed/opencode-configurator/blob/main/LICENSE)
[![Buy me a brew](https://img.shields.io/badge/Buy%20me%20a%20brew-FF5E5B?style=flat-square&logo=ko-fi&logoColor=white)](https://ko-fi.com/pixelqubed)

A graphical editor for OpenCode's whole configuration. It adds a **Configuration** page to **OpenCode Desktop**'s
Settings (2.4.5 or later) for everything in `opencode.json(c)`, including what Desktop's own screens leave to a text
editor: agents, providers, permission rules, MCP servers, compaction and more.

- **Every setting explained**, with an example for typed fields and a link to the OpenCode documentation.
- **Where each value comes from:** the file that sets it, what overrides it and the value in effect.
- **A diff before every save**, with when it takes effect, and a history you can roll back.
- **Your files stay yours:** only the settings you change are edited; comments and formatting are kept.
- **Search, a model catalogue and diagnostics** for ignored settings, invalid values and shadowed permission rules.

![The Configuration page: scope, file and search at the top, tabs for each area, and a setting's tooltip saying where its value comes from](https://raw.githubusercontent.com/PixelQubed/opencode-configurator/main/docs/screenshots/hero.jpg)

## Install

```powershell
opencode plugin add @pixelqubed/opencode-configurator
```

Restart OpenCode Desktop, then open **Settings → Configuration**. To pin a version, install from a tarball or checkout,
upgrade or remove it, see [Installation](https://github.com/PixelQubed/opencode-configurator/blob/main/docs/install.md).

## Compatibility and limits

- **It writes only files OpenCode reads**, and only if the file is still as it was read. It runs no commands and makes
  no network requests of its own.
- **Credentials are masked by name and schema.** A secret inside a free-text value, such as a token in a URL, is shown
  as written and kept in history.
- **Qualified on Windows 11 with OpenCode Desktop 2.4.5**; the build and tests also run on Linux. macOS, other
  versions and screen readers are untested.
- **Some values in effect are computed**, not reported by the server, and are marked assumed where the rule is
  unconfirmed.
- Works on its own, and beside Extension Manager and Wide Mode.

Details: [security, known limits and how to report a problem](https://github.com/PixelQubed/opencode-configurator/blob/main/SECURITY.md).

## Documentation

- [Using the Configurator](https://github.com/PixelQubed/opencode-configurator/blob/main/docs/guide.md): what it does, the page, the safety model and screenshots.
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

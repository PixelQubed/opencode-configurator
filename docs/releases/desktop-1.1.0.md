# Desktop and terminal qualification for @pixelqubed/opencode-configurator 1.1.0

## Windows Desktop 2.5.1

All four packed candidates ran together in a disposable, signed-out profile on 13 December 2026.
Configurator 1.1.0, Status Bar 1.2.0, Wide Mode 1.2.0 and Extension Manager 1.3.0 activated.
Configuration opened the global opencode.json and displayed Default Agent on its Agents tab.

The Desktop bundle matched the previous stable release byte for byte. Only `package-lock.json`, `package.json`
changed in the Desktop and companion input set. The [previous Desktop checks](desktop-1.0.1.md)
remain applicable to unchanged controls and companion contracts.

PixelQubed authorised this release subject to successful preview and verification.
This record combines the earlier maintainer review with automated checks of the new packages.

## Terminal and service checks

The settings command opened full-screen tabs. Theme preview, cancellation, selection, direct edits, group reset and the live Status Bar preview worked. Disabling Configurator restored standalone controls.
Combined Windows terminal runs used OpenCode 2.5.1 and 2.4.5 in opposite plugin orders with synthetic readings.
Fresh installation and upgrade from 1.0.1 passed on OpenCode services 2.4.5 and 2.5.1.

## Local qualification inputs

- Source `a3b113450eebbfe177f18fdb4a52ec0e52135118`
- Desktop and companion inputs (SHA-256) `5c06827e369be6a03c27d77b53ce145c746b89d1033f07e982f6e4ae890a8a33`
- Local archive (SHA-256) `8f0b07dfd3740bcece3a6aaef5f80e75b40ef5d7a3c0b84d81a27ced9df0c68f`

The protected workflow builds, verifies and attests the release archive at the merge commit.

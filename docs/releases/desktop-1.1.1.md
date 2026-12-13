# Desktop and terminal qualification for @pixelqubed/opencode-configurator 1.1.1

## Windows Desktop 2.5.1

All four packed candidates ran together in a disposable, signed-out profile on 13 December 2026.
Configurator 1.1.1, Status Bar 1.2.1, Wide Mode 1.2.1 and Extension Manager 1.3.1 activated.
Configuration opened the global opencode.json and showed Default Agent on the Agents tab.

Only `package.json` changed in the Desktop and companion input set. The new description and search
keyword identify terminal support. Comparing the candidate with the published 1.1.0 archive
showed identical file lists and 49 byte-identical files, including every
runtime file. Only the README, changelog and package metadata differed.

PixelQubed authorised the documentation release. These automated checks supplement the
[previous native qualification](desktop-1.1.0.md) for unchanged Desktop and terminal behaviour.

## Terminal and service checks

The new screenshot comes from an isolated OpenCode 2.5.1 terminal on Windows using the published
plugins with demonstration data. The previous terminal checks apply to these identical runtime files.

Fresh installation and upgrade from 1.1.0 passed on OpenCode services 2.4.5 and 2.5.1.

## Local qualification inputs

- Tested source `fe2ba80c732a97275746e40826fc7ed439afb734`
- Identical tree on main `947c1e224471a0df0ecf439131e904a6acbb782f`
- Desktop and companion inputs (SHA-256) `1f2c648c4db293b5fd3450c5ce257b6a77947cabd9868a7f0ca3944515ecbc45`
- Local archive (SHA-256) `92e1d7db41467c5f73cbb7b38f122b5e4ff10ee64a8dd71c37a4e01c42cdd10d`

The protected workflow builds, verifies and attests the release archive at the merge commit.

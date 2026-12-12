# Desktop qualification for @pixelqubed/opencode-configurator 1.0.1

PixelQubed reviewed and accepted these results on 12 December 2026.

## Test environment

All four packed candidates loaded together in an isolated, signed-out OpenCode Desktop 2.5.1 profile on Windows 11 build 26200 at 125% display scaling. The session used Configurator 1.0.1, Wide Mode 1.1.0, Status Bar 1.1.3 and Extension Manager 1.2.0. No model sessions were created.

Changed Share from Manual to Disabled. Preview showed the change, Save persisted it after reopening settings, and rollback restored the original file byte for byte. Previewed a disposable agent description and discarded it. The file stayed unchanged. The host reported two unrecognised fields in the test configuration.

Fresh installation and upgrade from the previous stable package passed on OpenCode services 2.4.5 and 2.5.1. Native UI checks covered Desktop 2.5.1 only.

## Tested inputs

- Merged source `144d49c79755aabb0a39f2c7dad6b40bcb229d70`
- Desktop and companion inputs (SHA-256) `fd6d5cd0acfd7c83eab3921ac8667d064e9dc4e57d509f4a2513665adbe1a2f4`
- Local qualification archive (SHA-256) `47862ff9569b72a8e7f3af749a773fde740885619e80483c7ade51be2616900a`

The release workflow builds and attests its own archive from the release commit.

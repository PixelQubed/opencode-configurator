#!/usr/bin/env node
/**
 * Copies the pure, qualified modules this package shares with OpenCode Extension Manager into src/shared/, unchanged,
 * and records where they came from. The configurator never imports Extension Manager at run time: the copies are
 * tracked here, and test/shared.test.ts fails if one is edited without running this script again.
 *
 *   node scripts/sync-shared.mjs <path to an opencode-extension-manager checkout>
 *
 * The checkout's copies must be committed (no local changes), so the recorded commit is exactly what was copied.
 */
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

/** Paths relative to the Extension Manager's src/, kept at the same relative place under src/shared/. */
export const FILES = ["core/jsonc-edit.ts", "core/options.ts", "gui/option-fields.ts"]

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const source = process.argv[2]
if (!source) throw new Error("usage: node scripts/sync-shared.mjs <opencode-extension-manager checkout>")
const git = (...args) => execFileSync("git", ["-C", resolve(source), ...args], { encoding: "utf8" }).trim()

const dirty = git("status", "--porcelain", "--", ...FILES.map((file) => `src/${file}`))
if (dirty) throw new Error(`these shared files have uncommitted changes in ${source}:\n${dirty}`)
const commit = git("rev-parse", "HEAD")
const files = {}
for (const file of FILES) {
  const from = join(resolve(source), "src", file)
  const to = join(root, "src", "shared", file)
  mkdirSync(dirname(to), { recursive: true })
  copyFileSync(from, to)
  // Hashed with LF line endings, as committed, so a Windows checkout (CRLF) and a Linux one agree.
  files[file] = createHash("sha256").update(readFileSync(to, "utf8").replace(/\r\n/g, "\n")).digest("hex")
}
const manifest = { repository: "https://github.com/PixelQubed/opencode-extension-manager", commit, files }
writeFileSync(join(root, "src", "shared", "SOURCE.json"), JSON.stringify(manifest, null, 2) + "\n")
console.log(`copied ${FILES.length} files from ${commit}`)

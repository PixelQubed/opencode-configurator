import { afterEach, beforeEach, expect, test } from "bun:test"
import { link, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { parseJsonc } from "../src/shared/core/jsonc-edit"
import { localCliPage } from "../src/tui/opencode"
import type { SettingsPage } from "../src/tui/settings"

let root: string
let file: string

beforeEach(async () => {
  root = await mkdtemp(join(await realpath(tmpdir()), "configurator-cli-"))
  file = join(root, "cli.json")
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

function field(page: SettingsPage, id: string) {
  const found = page.sections().flatMap((section) => section.fields).find((field) => field.id === id)
  if (!found) throw new Error(`Missing field ${id}`)
  return found
}

async function open(env: NodeJS.ProcessEnv = { OPENCODE_CONFIG_DIR: root }, version = "2.5.1") {
  const page = localCliPage({ version, env, home: root, themeMode: () => "dark" })
  await field(page, "refresh").run!()
  return page
}

test("reopening after a native settings edit reads the updated profile", async () => {
  const page = await open()
  await writeFile(file, '{"animations":false}')
  await page.refresh!()
  expect(field(page, "animations").value).toBe(false)
})

test.each(["2.4.5", "2.5.1"])("%s edits the common local settings and restores previous bytes", async (version) => {
  const initial = '\uFEFF{\r\n  // personal appearance\r\n  "theme": {"mode": "light"},\r\n  "mouse": true, // this comment stays with mouse\r\n  "extra": {"apiToken": "private-test-value"},\r\n}\r\n'
  await writeFile(file, initial)
  const page = await open({ OPENCODE_CONFIG_DIR: root }, version)
  expect(field(page, "theme.mode").help).toContain("Active appearance Dark")
  expect(field(page, "mouse").help).toContain("Saved On")
  await field(page, "mouse").set!(false)
  const saved = await readFile(file, "utf8")
  expect(saved).toBe(initial.replace('"mouse": true', '"mouse": false'))
  expect(page.sections().flatMap((section) => section.fields).map((item) => item.help).join(" ")).not.toContain("private-test-value")
  await field(page, "restore").run!()
  expect(await readFile(file, "utf8")).toBe(initial)
})

test("shows saved, inline, legacy and invalid settings without exposing unrecognised values", async () => {
  await writeFile(file, JSON.stringify({ animations: false, theme: { mode: "light" }, tabs: { enabled: false }, cursor: { style: "private-control" } }))
  const page = await open({ OPENCODE_CONFIG_DIR: root, OPENCODE_CLI_CONFIG_CONTENT: '{"theme":{"mode":"dark"},"mouse": false}' })
  expect(field(page, "theme.mode").help).toContain("Saved light. Inferred dark (Inline override)")
  expect(field(page, "mouse").help).toContain("Saved Unset. Inferred Off (Inline override)")
  expect(field(page, "animations").value).toBe(false)
  expect(field(page, "tabs.mode").help).toContain("Inferred off (Legacy tab setting)")
  expect(field(page, "cursor.style").help).toContain("Saved Invalid. Inferred Unavailable")
  expect(field(page, "cursor.style").value).toBeUndefined()
  expect(field(page, "cursor.style").help).not.toContain("private-control")
  await field(page, "cursor.style").set!("line")
  expect(field(page, "cursor.style").value).toBe("line")
})

test("resets individual settings and groups, preserving unknown siblings, comments and explicit false", async () => {
  const initial = '// keep the file comment\n{\n  "theme": { "mode": "dark", "name": "ocean", "extra": "untouched" },\n  "animations": false,\n  "mouse": false\n}\n'
  await writeFile(file, initial)
  const page = await open()
  await field(page, "theme.mode").reset!()
  expect(field(page, "theme.mode").value).toBeUndefined()
  expect(field(page, "theme.mode").reset).toBeUndefined()
  await page.sections().find((section) => section.id === "appearance")!.reset!()
  const saved = await readFile(file, "utf8")
  expect(saved).toContain("// keep the file comment")
  expect(parseJsonc(saved).value).toEqual({ theme: { extra: "untouched" }, mouse: false })
  expect(page.sections().find((section) => section.id === "appearance")!.reset).toBeUndefined()
})

test("resolves only the client profile, creates its schema-tagged cli.json and does not expose undo for first creation", async () => {
  const xdg = join(root, "xdg")
  const expected = join(xdg, "opencode", "cli.json")
  const homeCli = join(root, ".config", "opencode", "cli.json")
  await mkdir(dirname(expected), { recursive: true })
  await mkdir(dirname(homeCli), { recursive: true })
  await writeFile(homeCli, '{"mouse": true}')
  await writeFile(file, '{"mouse": true}')
  const page = await open({ XDG_CONFIG_HOME: xdg })
  expect(field(page, "config-status").help).toContain("will create local cli.json")
  expect(field(page, "theme.name").validate!("深い Ocean-2")).toBeUndefined()
  expect(field(page, "theme.name").validate!("../elsewhere")).toContain("Use a theme name")
  await field(page, "theme.name").set!("深い Ocean-2")
  expect(parseJsonc(await readFile(expected, "utf8")).value).toEqual({ $schema: "https://opencode.ai/v2/cli.json", theme: { name: "深い Ocean-2" } })
  expect(await readFile(file, "utf8")).toBe('{"mouse": true}')
  expect(await readFile(homeCli, "utf8")).toBe('{"mouse": true}')
  expect(page.sections().flatMap((section) => section.fields).find((item) => item.id === "restore")).toBeUndefined()
})

test("refuses changed files, stale controls and undo after an external edit", async () => {
  await writeFile(file, '{"mouse": true}')
  const page = await open()
  const stale = field(page, "mouse")
  await writeFile(file, '{"mouse": true, "extra": 1}')
  await expect(stale.set!(false)).rejects.toThrow("changed since this preview")
  expect(field(page, "config-status").help).toContain("Refresh")
  await field(page, "refresh").run!()
  await expect(stale.set!(false)).rejects.toThrow("preview is out of date")
  await field(page, "mouse").set!(true)
  expect(await readFile(file, "utf8")).toBe('{"mouse": true, "extra": 1}')
  await field(page, "mouse").set!(false)
  const undo = field(page, "restore")
  await writeFile(file, '{"mouse": false, "extra": 2}')
  await expect(undo.run!()).rejects.toThrow("changed since this preview")
  expect(await readFile(file, "utf8")).toBe('{"mouse": false, "extra": 2}')
})

test.each(['{"mouse": true, "mouse": false}', '{"__proto__": {"mouse": false}}', '{"theme": ', '[]'])("does not edit malformed or ambiguous JSONC %s", async (initial) => {
  await writeFile(file, initial)
  const page = await open()
  expect(page.sections().map((section) => section.id)).toEqual(["local"])
  expect(field(page, "config-status").help).toContain("Correct")
  expect(await readFile(file, "utf8")).toBe(initial)
})

test("keeps an incompatible nested container intact while other groups remain editable", async () => {
  await writeFile(file, '{"theme": false, "mouse": true}')
  const page = await open()
  expect(field(page, "theme.mode").set).toBeUndefined()
  expect(field(page, "theme.mode").reset).toBeUndefined()
  await field(page, "mouse").set!(false)
  expect(parseJsonc(await readFile(file, "utf8")).value).toEqual({ theme: false, mouse: false })
})

test("refuses relative profile paths, linked files, non-directories and unknown versions", async () => {
  const relative = await open({ OPENCODE_CONFIG_DIR: "candidate-profile" })
  expect(field(relative, "config-status").help).toContain("absolute local path")
  const original = join(root, "unrelated.json")
  await writeFile(original, '{"mouse": true}')
  await link(original, file)
  const linked = await open()
  expect(field(linked, "config-status").help).toContain("regular file with no links")
  const nonDirectory = await open({ OPENCODE_CONFIG_DIR: original })
  expect(field(nonDirectory, "config-status").help).toContain("must be a directory")
  expect(await readFile(original, "utf8")).toBe('{"mouse": true}')
  const unknown = localCliPage({ version: "2.5.2", env: { OPENCODE_CONFIG_DIR: root }, themeMode: () => "dark" })
  expect(field(unknown, "compatibility").help).toContain("2.4.5 and 2.5.1")
})

test.skipIf(process.platform === "win32")("refuses a profile directory whose ancestor is a symbolic link", async () => {
  const profile = join(root, "config", "profile")
  const shortcut = join(root, "shortcut")
  await mkdir(profile, { recursive: true })
  await symlink(dirname(profile), shortcut, "dir")
  const page = await open({ OPENCODE_CONFIG_DIR: join(shortcut, "profile") })
  expect(field(page, "config-status").help).toContain("resolves through a link")
})

import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { readFileSync } from "node:fs"
import { parseJsonc } from "../src/shared/core/jsonc-edit"
import { placeLayers } from "../src/core/layers"
import { Configurator } from "../src/main/configurator"
import { hashText } from "../src/main/files"
import type { HistoryEntry, Snapshot } from "../src/types"

const openapi = JSON.parse(readFileSync(join(import.meta.dir, "fixtures", "openapi-config-2.4.5.json"), "utf8"))

let root: string
let globalDir: string
let project: string
let history: HistoryEntry[]
let configurator: Configurator

/** A server that lists the documents that exist and parse, decoding them by dropping what it does not know. */
async function entries(location?: string) {
  const out: unknown[] = []
  const add = async (path: string) => {
    try {
      const parsed = parseJsonc(await readFile(path, "utf8"))
      if (!parsed.value) return
      const { mystery: _m, ...info } = parsed.value
      out.push({ type: "document", path, info })
    } catch {
      // Missing.
    }
  }
  for (const name of ["opencode.json", "opencode.jsonc"]) await add(join(globalDir, name))
  out.push({ type: "directory", path: globalDir })
  if (location) for (const name of ["opencode.json", "opencode.jsonc"]) await add(join(location, name))
  return out
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "configurator-"))
  globalDir = join(root, "config")
  project = join(root, "project")
  await mkdir(globalDir, { recursive: true })
  await mkdir(project, { recursive: true })
  history = []
  configurator = new Configurator({
    sidecar: {
      openapi: async () => openapi,
      version: async () => "2.4.5",
      config: async (location?: string) => entries(location),
      models: async () => [{ providerID: "opencode", modelID: "big-pickle", name: "Big Pickle", variants: [] }],
      agents: async () => [{ id: "build", name: "build", mode: "primary", hidden: false, permissions: [] }],
      shells: async () => [{ name: "pwsh", path: "C:\\pwsh.exe", acceptable: true }],
      projects: async () => [{ id: "p", directory: project }],
    },
    globalDir: join(root, "unused"),
    managedDir: join(root, "managed"),
    history: { get: () => history, set: (next) => void (history = [...next]) },
  })
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

const layer = (snapshot: Snapshot, path: string) => snapshot.layers.find((item) => item.path === path)!

describe("snapshot", () => {
  test("lists layers in reading order, with files that do not exist yet", async () => {
    await writeFile(join(globalDir, "opencode.json"), '{ "share": "manual" }')
    await writeFile(join(project, "opencode.json"), '{ "model": "opencode/big-pickle" }')
    const snapshot = await configurator.snapshot(project)
    expect(snapshot.globalDir).toBe(globalDir)
    expect(snapshot.layers.map((item) => [item.kind, item.path.slice(root.length + 1), item.read, item.exists])).toEqual([
      ["global", join("config", "opencode.json"), true, true],
      ["global", join("config", "opencode.jsonc"), false, false],
      ["project", join("project", "opencode.json"), true, true],
      ["project", join("project", "opencode.jsonc"), false, false],
      ["project-dir", join("project", ".opencode", "opencode.json"), false, false],
      ["project-dir", join("project", ".opencode", "opencode.jsonc"), false, false],
    ])
    expect(snapshot.schema?.version).toBe("2.4.5")
  })

  test("masks credentials and reports what the server ignored", async () => {
    await writeFile(join(globalDir, "opencode.jsonc"), '{\n  // c\n  "providers": { "x": { "settings": { "apiKey": "sk-secret" } } },\n  "mystery": 1,\n  "model": "opencode/gone"\n}\n')
    const snapshot = await configurator.snapshot("")
    const global = layer(snapshot, join(globalDir, "opencode.jsonc"))
    expect(JSON.stringify(global)).not.toContain("sk-secret")
    expect(global.secrets).toBe(1)
    const codes = snapshot.diagnostics.map((item) => `${item.code}:${item.path ?? ""}`)
    expect(codes).toContain("ignored-unknown:/mystery")
    expect(codes).toContain("model-unknown-model:/model")
  })

  test("names a file that does not parse", async () => {
    await writeFile(join(globalDir, "opencode.json"), "{ broken")
    const snapshot = await configurator.snapshot("")
    expect(snapshot.diagnostics.some((item) => item.code === "parse")).toBe(true)
    expect(layer(snapshot, join(globalDir, "opencode.json")).read).toBe(false)
  })
})

describe("saving", () => {
  test("changes only the edited setting, keeping comments and hidden credentials", async () => {
    const path = join(globalDir, "opencode.jsonc")
    const text = '{\n  // keep me\n  "share": "manual",\n  "providers": { "x": { "settings": { "apiKey": "sk-secret" } } }, // trailing\n}\n'
    await writeFile(path, text)
    const snapshot = await configurator.snapshot("")
    const opened = layer(snapshot, path)
    const value = { ...opened.file!, share: "auto", default_agent: "build" }
    const preview = await configurator.preview({ location: "", file: path, base: opened.file!, value, hash: opened.hash })
    expect(preview.ok).toBe(true)
    expect(JSON.stringify(preview.diff)).not.toContain("sk-secret")
    expect(preview.applies).toEqual([{ applies: "live", keys: ["share", "default_agent"] }])
    const result = await configurator.save({ location: "", file: path, base: opened.file!, value, hash: opened.hash })
    expect(result).toMatchObject({ ok: true })
    const written = await readFile(path, "utf8")
    expect(written).toContain("// keep me")
    expect(written).toContain("// trailing")
    expect(written).toContain('"apiKey": "sk-secret"')
    expect(parseJsonc(written).value).toEqual({ share: "auto", providers: { x: { settings: { apiKey: "sk-secret" } } }, default_agent: "build" })
    expect(JSON.stringify(history)).not.toContain("sk-secret")
  })

  test("creates a project file that does not exist yet", async () => {
    const path = join(project, "opencode.json")
    const result = await configurator.save({ location: project, file: path, base: null, value: { default_agent: "build" }, hash: "" })
    expect(result.ok).toBe(true)
    expect(parseJsonc(await readFile(path, "utf8")).value).toEqual({ default_agent: "build" })
  })

  test("refuses a file the server does not read, a stale editor, invalid values and moved credentials", async () => {
    const outside = join(root, "elsewhere.json")
    expect((await configurator.save({ location: "", file: outside, base: null, value: { share: "auto" }, hash: "" })).ok).toBe(false)
    const path = join(globalDir, "opencode.json")
    await writeFile(path, '{ "share": "manual", "providers": { "x": { "settings": { "apiKey": "k-123" } } } }')
    const stale = await configurator.save({ location: "", file: path, base: { share: "manual" }, value: { share: "auto" }, hash: hashText("other") })
    expect(stale.error).toContain("changed since")
    const opened = layer(await configurator.snapshot(""), path)
    const invalid = await configurator.save({ location: "", file: path, base: opened.file!, value: { ...opened.file!, share: "sometimes" }, hash: opened.hash })
    expect(invalid.error).toContain("/share")
    const moved = await configurator.save({ location: "", file: path, base: opened.file!, value: { ...opened.file!, username: "«hidden»" }, hash: opened.hash })
    expect(moved.error).toContain("hidden value")
    expect(await readFile(path, "utf8")).toBe('{ "share": "manual", "providers": { "x": { "settings": { "apiKey": "k-123" } } } }')
  })

  test("refuses a project the server does not know", async () => {
    const result = await configurator.save({ location: join(root, "nope"), file: join(root, "nope", "opencode.json"), base: null, value: { share: "auto" }, hash: "" })
    expect(result.ok).toBe(false)
  })

  test("service.json is masked and saved, and needs a server restart", async () => {
    const path = join(globalDir, "service.json")
    await writeFile(path, '{ "port": 4096, "password": "pw-1", "env": { "TOKEN": "t-1" } }')
    const snapshot = await configurator.snapshot("")
    expect(snapshot.service.value).toEqual({ port: 4096, password: "«hidden»", env: { TOKEN: "«hidden»" } })
    const result = await configurator.save({ location: "", file: path, base: snapshot.service.value!, value: { ...snapshot.service.value!, port: 4097 }, hash: snapshot.service.hash })
    expect(result.applies).toEqual([{ applies: "service-restart", keys: ["port"] }])
    expect(parseJsonc(await readFile(path, "utf8")).value).toEqual({ port: 4097, password: "pw-1", env: { TOKEN: "t-1" } })
  })
})

describe("rollback", () => {
  test("restores an earlier save, and refuses when the setting changed since", async () => {
    const path = join(globalDir, "opencode.json")
    await writeFile(path, '{\n  "share": "manual"\n}\n')
    let opened = layer(await configurator.snapshot(""), path)
    const saved = await configurator.save({ location: "", file: path, base: opened.file!, value: { share: "auto" }, hash: opened.hash })
    const rolled = await configurator.rollback({ location: "", file: path, id: saved.entry!.id })
    expect(rolled.ok).toBe(true)
    expect(await readFile(path, "utf8")).toBe('{\n  "share": "manual"\n}\n')
    expect(configurator.history(path).map((entry) => entry.kind)).toEqual(["rollback", "save"])

    opened = layer(await configurator.snapshot(""), path)
    const again = await configurator.save({ location: "", file: path, base: opened.file!, value: { share: "auto" }, hash: opened.hash })
    await writeFile(path, '{ "share": "disabled" }')
    const refused = await configurator.rollback({ location: "", file: path, id: again.entry!.id })
    expect(refused.ok).toBe(false)
    expect(refused.error).toContain("share")
    expect(await readFile(path, "utf8")).toBe('{ "share": "disabled" }')
  })
})

describe("placement", () => {
  test("a managed file is read twice: policies first, the rest last", () => {
    const managed = join(root, "managed")
    const placed = placeLayers({
      entries: [
        { type: "document", path: join(managed, "opencode.json"), info: { policies: [] } },
        { type: "document", path: join(globalDir, "opencode.json"), info: {} },
        { type: "document", info: { share: "auto" } },
        { type: "document", path: join(managed, "opencode.json"), info: { share: "disabled" } },
      ],
      globalDir,
      location: "",
      managedDir: managed,
    })
    expect(placed.map((item) => [item.kind, item.read])).toEqual([
      ["managed", true],
      ["global", true],
      ["global", false],
      ["environment", true],
      ["managed", true],
    ])
    expect(new Set(placed.map((item) => item.id)).size).toBe(placed.length)
  })
})

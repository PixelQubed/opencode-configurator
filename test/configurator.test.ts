import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { readFileSync } from "node:fs"
import { parseJsonc } from "../src/shared/core/jsonc-edit"
import { placeLayers } from "../src/core/layers"
import { Configurator } from "../src/main/configurator"
import { ConcurrentEditError, atomicWrite, hashText, readState } from "../src/main/files"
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

let mcpServers: string[] = []
let mcpState = new Map<string, { status: string; error?: string }>()
let mcpCalls: string[] = []

beforeEach(async () => {
  mcpServers = ["docs", "broken"]
  mcpState = new Map()
  mcpCalls = []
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
      models: async () => [
        {
          providerID: "opencode", modelID: "big-pickle", name: "Big Pickle", variants: [{ id: "high" }], status: "active", enabled: true,
          settings: { apiKey: "sk-should-never-leave" }, headers: { authorization: "Bearer x" },
          capabilities: { tools: true, temperature: false, input: ["text"], output: ["text"] },
          cost: [{ input: 1, output: 2, cache: { read: 0.5 } }], limit: { context: 200000, output: 32000 }, time: { released: 1760659200000 },
        },
      ],
      agents: async () => [{ id: "build", name: "build", mode: "primary", hidden: false, permissions: [] }],
      shells: async () => [{ name: "pwsh", path: "C:\\pwsh.exe", acceptable: true }],
      projects: async () => [{ id: "p", directory: project }],
      mcp: async () => mcpServers.map((name) => ({ name, status: mcpState.get(name) ?? { status: "disabled" } })),
      mcpAction: async (name: string, action: "connect" | "disconnect") => {
        mcpCalls.push(`${action} ${name}`)
        if (name === "broken") {
          mcpState.set(name, { status: "failed", error: "spawn ENOENT" })
          throw new Error("The OpenCode server answered HTTP 500 for /api/experimental/mcp/broken/connect.")
        }
        mcpState.set(name, { status: action === "connect" ? "connected" : "disabled" })
      },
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

  test("a setting written twice is not edited at the occurrence that has no effect", async () => {
    const path = join(globalDir, "opencode.json")
    // JSON and JSONC parsers keep the last of two equal keys: "auto" is in effect here.
    const text = '{ "share": "manual", "share": "auto", "model": "opencode/big-pickle" }'
    await writeFile(path, text)
    const opened = layer(await configurator.snapshot(""), path)
    expect(opened.file).toEqual({ share: "auto", model: "opencode/big-pickle" })
    const changed = await configurator.save({ location: "", file: path, base: opened.file!, value: { ...opened.file!, share: "disabled" }, hash: opened.hash })
    expect(changed).toMatchObject({ ok: false })
    expect(changed.error).toContain("share")
    const { share: _share, ...rest } = opened.file!
    const removed = await configurator.save({ location: "", file: path, base: opened.file!, value: rest, hash: opened.hash })
    expect(removed).toMatchObject({ ok: false })
    expect(await readFile(path, "utf8")).toBe(text)
    // Other settings of the same file can still be saved.
    expect(await configurator.save({ location: "", file: path, base: opened.file!, value: { ...opened.file!, model: "opencode/x" }, hash: opened.hash })).toMatchObject({ ok: true })
  })

  test("a file that starts with a UTF-8 byte order mark is read, and keeps the mark when saved", async () => {
    const BOM = String.fromCharCode(0xfeff)
    const path = join(globalDir, "opencode.json")
    await writeFile(path, BOM + '{\n  // c\n  "share": "manual"\n}\n')
    const opened = layer(await configurator.snapshot(""), path)
    expect(opened.parseError).toBe("")
    expect(opened.file).toEqual({ share: "manual" })
    expect(await configurator.save({ location: "", file: path, base: opened.file!, value: { share: "auto" }, hash: opened.hash })).toMatchObject({ ok: true })
    expect(await readFile(path, "utf8")).toBe(BOM + '{\n  // c\n  "share": "auto"\n}\n')
  })

  test("preview and rollback refuse a change shadowed by a duplicate key", async () => {
    const path = join(globalDir, "opencode.json")
    await writeFile(path, '{"share":"manual"}')
    const opened = layer(await configurator.snapshot(""), path)
    const saved = await configurator.save({ location: "", file: path, base: opened.file!, value: { share: "auto" }, hash: opened.hash })
    expect(saved.ok).toBe(true)
    const duplicate = '{"share":"manual","share":"auto"}'
    await writeFile(path, duplicate)
    const current = layer(await configurator.snapshot(""), path)
    const preview = await configurator.preview({ location: "", file: path, base: current.file!, value: { share: "disabled" }, hash: current.hash })
    expect(preview.ok).toBe(false)
    const rollback = await configurator.rollback({ location: "", file: path, id: saved.entry!.id })
    expect(rollback.ok).toBe(false)
    expect(await readFile(path, "utf8")).toBe(duplicate)
    expect(history).toHaveLength(1)
  })

  test("appending instructions keeps an inline comment with the original entry", async () => {
    const path = join(globalDir, "opencode.jsonc")
    for (const eol of ["\n", "\r\n"]) {
      for (const comma of ["", ","]) {
        for (const note of ["// first.md only", "/* first.md only */"]) {
          const lines = ['{', '  "instructions": [', '    "first.md"' + comma + ' ' + note, '  ]', '}']
          await writeFile(path, lines.join(eol))
          const opened = layer(await configurator.snapshot(""), path)
          const value = { instructions: ["first.md", "next.md", "last.md"] }
          const saved = await configurator.save({ location: "", file: path, hash: opened.hash, base: opened.file!, value })
          expect(saved.ok).toBe(true)
          lines.splice(2, 1, '    "first.md", ' + note, '    "next.md",', '    "last.md"' + comma)
          expect(await readFile(path, "utf8")).toBe(lines.join(eol))
        }
      }
    }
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

describe("which file is written", () => {
  test("the path the server lists, not the spelling the window sent", async () => {
    // The match ignores case; on a case-sensitive file system a differently-cased name is another file.
    const listed = join(globalDir, "opencode.json")
    const sent = join(globalDir, "OPENCODE.JSON")
    const result = await configurator.save({ location: "", file: sent, base: null, value: { default_agent: "build" }, hash: "" })
    expect(result.ok).toBe(true)
    expect(await readdir(globalDir)).toEqual(["opencode.json"])
    expect(history[0]?.file).toBe(listed)
    expect(await configurator.rollback({ location: "", file: sent, id: history[0]!.id })).toMatchObject({ ok: true })
    expect(await readdir(globalDir)).toEqual(["opencode.json"])
  })
})

describe("atomic write", () => {
  test("leaves no temporary file behind, after a write or a refusal", async () => {
    const path = join(globalDir, "opencode.json")
    await writeFile(path, "{}")
    const state = await readState(path)
    await atomicWrite(state, '{ "share": "auto" }')
    expect(await readFile(path, "utf8")).toBe('{ "share": "auto" }')
    // The file changed after it was read: the write is refused and the folder holds only the file.
    await expect(atomicWrite(state, "{ }")).rejects.toBeInstanceOf(ConcurrentEditError)
    expect(await readFile(path, "utf8")).toBe('{ "share": "auto" }')
    expect(await readdir(globalDir)).toEqual(["opencode.json"])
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

describe("server details", () => {
  test("the model catalogue carries descriptive metadata and never the server's settings or headers", async () => {
    const snapshot = await configurator.snapshot("")
    const model = snapshot.models[0]!
    expect(model.variants).toEqual(["high"])
    expect(model.info).toEqual({
      status: "active", enabled: true, released: 1760659200000,
      limit: { context: 200000, input: undefined, output: 32000 },
      cost: { input: 1, output: 2, cacheRead: 0.5, cacheWrite: undefined },
      capabilities: ["tools"], input: ["text"], output: ["text"],
    })
    expect(JSON.stringify(snapshot)).not.toContain("sk-should-never-leave")
    expect(JSON.stringify(snapshot)).not.toContain("Bearer")
  })
  test("MCP servers are listed with their status, and connected or disconnected on request", async () => {
    expect((await configurator.snapshot("")).mcp).toEqual([{ name: "docs", status: "disabled" }, { name: "broken", status: "disabled" }])
    expect(await configurator.mcpAction({ location: "", name: "docs", action: "connect" })).toEqual({ ok: true, error: "", server: { name: "docs", status: "connected" } })
    const failed = await configurator.mcpAction({ location: "", name: "broken", action: "connect" })
    expect(failed.ok).toBe(false)
    expect(failed.server).toEqual({ name: "broken", status: "failed", error: "spawn ENOENT" })
    // A server the server does not list (not saved yet) is refused without calling it.
    expect((await configurator.mcpAction({ location: "", name: "draft", action: "connect" })).ok).toBe(false)
    expect((await configurator.mcpAction({ location: join(root, "elsewhere"), name: "docs", action: "connect" })).ok).toBe(false)
    expect(mcpCalls).toEqual(["connect docs", "connect broken"])
  })
})

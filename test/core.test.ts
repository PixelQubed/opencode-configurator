import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { createHash } from "node:crypto"
import { join } from "node:path"
import { validate, type Json } from "../src/shared/core/options"
import { changedPaths } from "../src/core/changes"
import { same } from "../src/shared/gui/option-fields"
import { combine, provenance, ruleAt, trace, unitOf } from "../src/core/merge"
import { covers, evaluate, matches, shadowed, withDraft } from "../src/core/permissions"
import { availability, formatModel, parseModel } from "../src/core/models"
import { configSchema, discriminator, schemaAt } from "../src/core/schema"
import { diffLines, redact } from "../src/core/diff"
import { record, rollbackPlan, sensitive } from "../src/core/history"
import { maskDocument } from "../src/core/secrets"
import { SERVICE_SCHEMA } from "../src/core/service"
import { appliesFor } from "../src/core/applies"
import { buildIndex, search } from "../src/core/search"
import { applyMinimal, listSteps } from "../src/core/list-edit"
import { parseJsonc } from "../src/shared/core/jsonc-edit"
import { DOCS_ROOT, docsFor, noteFor, titleCase } from "../src/core/descriptions"
import { choiceOf, humanise, keyOf, optionLabel } from "../src/gui/format"
import type { JsonSchema } from "../src/shared/core/options"

const fixture = JSON.parse(readFileSync(join(import.meta.dir, "fixtures", "openapi-config-2.4.5.json"), "utf8"))

describe("shared modules", () => {
  test("are unchanged copies of the recorded Extension Manager files", () => {
    const manifest = JSON.parse(readFileSync(join(import.meta.dir, "..", "src", "shared", "SOURCE.json"), "utf8")) as { files: Record<string, string> }
    for (const [file, hash] of Object.entries(manifest.files)) {
      // LF line endings, as committed: a Windows checkout may hold CRLF, and the recorded hash must hold on both.
      const text = readFileSync(join(import.meta.dir, "..", "src", "shared", file), "utf8").replace(/\r\n/g, "\n")
      const actual = createHash("sha256").update(text).digest("hex")
      expect({ file, hash: actual }).toEqual({ file, hash })
    }
  })
})

describe("descriptions, examples and documentation links", () => {
  const schema = configSchema(fixture, "2.4.5")
  /** Every setting of the schema: properties, through collections, lists and alternatives. */
  const settings = (node: JsonSchema, path: string[], out: { path: string; schema: JsonSchema }[]) => {
    for (const form of [node, ...((node.anyOf ?? node.oneOf ?? []) as JsonSchema[])]) {
      for (const [key, child] of Object.entries(form.properties ?? {})) {
        out.push({ path: [...path, key].join("."), schema: child })
        settings(child, [...path, key], out)
      }
      if (form.additionalProperties && typeof form.additionalProperties === "object") settings(form.additionalProperties, [...path, "*"], out)
      if (form.items) settings(form.items, path, out)
    }
    return out
  }
  const all = settings(schema.root, [], [])

  test("every 2.4.5 setting has a description", () => {
    expect(all.length).toBeGreaterThan(250)
    expect(all.filter((item) => !item.schema.description?.trim()).map((item) => item.path)).toEqual([])
  })
  test("descriptions are sentences in UK English", () => {
    for (const { path, schema: node } of all) {
      const text = node.description!
      expect({ path, capital: /^[A-Z$"{0-9]/.test(text), stop: /[.)]$/.test(text) }).toEqual({ path, capital: true, stop: true })
      // "initialize" is left out: OpenCode's own description of `protocol` names the MCP initialize handshake.
      expect({ path, us: /\b(color|behavior|organization|authorization server|initialized)\b/.test(text) }).toEqual({ path, us: false })
    }
  })
  test("documentation links point at opencode.ai pages, and only where the documentation covers the setting", () => {
    const links = all.map((item) => item.schema["x-cfg-docs"]).filter((url): url is string => typeof url === "string")
    expect(links.length).toBeGreaterThan(150)
    for (const url of links) expect(url.startsWith(DOCS_ROOT)).toBe(true)
    expect(docsFor(["agents", "build", "steps"])).toBe(`${DOCS_ROOT}agents/#steps`)
    expect(docsFor(["agents", "build", "permissions"])).toBe(`${DOCS_ROOT}permissions/`)
    expect(docsFor(["experimental", "subagent_depth"])).toBe(`${DOCS_ROOT}config/#subagent-depth`)
    expect(docsFor(["lsp"])).toBeUndefined()
  })
  test("a description the server publishes wins over the table's", () => {
    const protocol = schemaAt(schema.root, ["mcp", "servers", "x", "protocol"])
    expect(protocol?.description).toContain("probes for the 2026-07-28 revision")
    expect(protocol?.["x-cfg-labels"]).toEqual({ auto: "Automatic", legacy: "Legacy" })
  })
  test("typed settings carry an example; endings match anywhere", () => {
    expect(schemaAt(schema.root, ["timezone"])?.examples).toEqual(["Europe/London"])
    expect(noteFor(["agents", "*", "model", "providerID"])?.t).toBe("Provider ID")
    expect(noteFor(["providers", "*", "models", "*", "cost", "cache", "read"])?.e).toBe("0.3")
  })
})

describe("labels", () => {
  test("keys read as words, with names and acronyms spelt their way", () => {
    expect(humanise("full_codemode")).toBe("Full Code Mode")
    expect(humanise("opencode_api")).toBe("OpenCode API")
    expect(humanise("headerTimeout")).toBe("Header Timeout")
    expect(humanise("redirect_uri")).toBe("Redirect URI")
    expect(humanise("websearch")).toBe("Web Search")
  })
  test("every setting's name is in title case; short joining words stay lower case", () => {
    expect(titleCase("Time zone")).toBe("Time Zone")
    expect(titleCase("Files the server reads")).toBe("Files the Server Reads")
    expect(titleCase("Skills, commands and plugins")).toBe("Skills, Commands and Plugins")
    expect(titleCase("Built-in servers")).toBe("Built-in Servers")
    expect(titleCase("Full-text index")).toBe("Full-Text Index")
    expect(titleCase("of the")).toBe("Of The")
    expect(titleCase("MCP skills")).toBe("MCP Skills")
    expect(titleCase("OAuth client ID")).toBe("OAuth Client ID")
    const schema = configSchema(fixture, "2.4.5")
    expect(schemaAt(schema.root, ["timezone"])?.title).toBe("Time Zone")
    const lower: string[] = []
    const visit = (node: JsonSchema | undefined, path: string[]) => {
      if (!node || typeof node !== "object") return
      for (const [key, child] of Object.entries(node.properties ?? {})) {
        const title = (child as JsonSchema).title
        if (typeof title === "string" && titleCase(title) !== title) lower.push(`${[...path, key].join(".")}: ${title}`)
        visit(child as JsonSchema, [...path, key])
      }
      if (node.additionalProperties && typeof node.additionalProperties === "object") visit(node.additionalProperties as JsonSchema, [...path, "*"])
      for (const item of [...(node.anyOf ?? []), ...(node.oneOf ?? [])]) visit(item as JsonSchema, path)
      if (node.items && typeof node.items === "object") visit(node.items as JsonSchema, path)
    }
    visit(schema.root, [])
    expect(lower).toEqual([])
  })
  test("plain option values gain a capital; identifiers stay as written", () => {
    expect(optionLabel("manual")).toBe("Manual")
    expect(optionLabel("auto", { auto: "Install automatically" })).toBe("Install automatically")
    expect(optionLabel("max_tokens")).toBe("max_tokens")
    expect(optionLabel("provider.use")).toBe("provider.use")
    expect(optionLabel("2026-07-28")).toBe("2026-07-28")
  })
  test("the app's select only ever sees position keys", () => {
    // OpenCode 2.4.5 builds [data-key="<value>"] without escaping: a quotation mark or a backslash in a value throws.
    const options = [{ value: '"manual"', label: "Manual" }, { value: "C:\\Users\\a\\opencode.json", label: "opencode.json" }]
    const keys = options.map((_, index) => keyOf(index))
    expect(keys.every((key) => /^o\d+$/.test(key))).toBe(true)
    expect(choiceOf(options, keys[1]!)?.value).toBe("C:\\Users\\a\\opencode.json")
    expect(choiceOf(options, '"manual"')).toBeUndefined()
  })
})

describe("schema from the 2.4.5 OpenAPI document", () => {
  const schema = configSchema(fixture, "2.4.5")
  test("dereferences every shape", () => {
    expect(schema.unresolved).toEqual([])
    expect(JSON.stringify(schema.root)).not.toContain("$ref")
    expect(Object.keys(schema.root.properties ?? {})).toContain("permissions")
    expect(schemaAt(schema.root, ["agents", "build", "mode"])?.enum).toEqual(["subagent", "primary", "all"])
    expect(schemaAt(schema.root, ["permissions"])?.items?.properties?.effect?.enum).toEqual(["allow", "deny", "ask"])
  })
  test("MCP servers are a union told apart by type", () => {
    const server = schemaAt(schema.root, ["mcp", "servers", "x"])!
    expect(discriminator(server)?.options.map((option) => option.value).sort()).toEqual(["local", "remote"])
  })
  test("validates real values", () => {
    expect(validate({ compaction: { auto: true }, default_agent: "build" }, schema.root).issues).toEqual([])
    const issues = validate({ compaction: { auto: "yes" }, mystery: 1 }, schema.root).issues
    expect(issues.some((issue) => issue.path === "/compaction/auto")).toBe(true)
    expect(issues.find((issue) => issue.path === "/mystery")?.undeclared).toBe(true)
  })
  test("refuses a document without the configuration schema", () => {
    expect(() => configSchema({ components: { schemas: {} } }, "x")).toThrow()
  })
})

describe("merge rules", () => {
  test("experimental is replaced whole by the last document that sets it", () => {
    expect(combine([{ experimental: { todo: true } }, { experimental: { artifacts: true } }])).toEqual({ experimental: { artifacts: true } })
    expect(unitOf(["experimental", "todo"]).path).toEqual(["experimental"])
    const values: Json[] = [{ experimental: { todo: true } }, { experimental: { artifacts: true } }]
    expect(provenance(values, 0, ["experimental", "todo"]).state).toBe("overridden")
    expect(provenance(values, 1, ["experimental", "todo"]).state).toBe("default")
  })
  test("compaction combines field by field", () => {
    const values: Json[] = [{ compaction: { auto: true, keep: { tokens: 10 } } }, { compaction: { background: true } }]
    expect(combine(values)).toEqual({ compaction: { auto: true, keep: { tokens: 10 }, background: true } })
    expect(provenance(values, 0, ["compaction", "auto"]).state).toBe("configured")
    expect(provenance(values, 1, ["compaction", "auto"]).state).toBe("inherited")
    expect(provenance(values, 0, ["compaction"]).state).toBe("configured")
  })
  test("permissions are joined in document order and each document adds", () => {
    const a = { action: "shell", resource: "*", effect: "ask" }
    const b = { action: "shell", resource: "git *", effect: "allow" }
    expect(combine([{ permissions: [a] }, { permissions: [b] }])).toEqual({ permissions: [a, b] })
    expect(provenance([{ permissions: [a] }, {}], 1, ["permissions"]).state).toBe("adds")
  })
  test("agents merge per field; MCP servers replace per name", () => {
    const merged = combine([{ agents: { build: { model: "a/b", steps: 3 } } }, { agents: { build: { steps: 5 } } }])
    expect(merged).toEqual({ agents: { build: { model: "a/b", steps: 5 } } })
    expect(combine([{ mcp: { servers: { x: { type: "local", command: ["a"], cwd: "c" } } } }, { mcp: { servers: { x: { type: "local", command: ["b"] } } } }])).toEqual({ mcp: { servers: { x: { type: "local", command: ["b"] } } } })
  })
  test("settings without a verified rule say so", () => {
    expect(ruleAt(["share"]).verified).toBe(false)
    expect(ruleAt(["lsp"]).verified).toBe(false)
    expect(ruleAt(["permissions"]).verified).toBe(true)
    for (const key of ["shell", "snapshots", "tool_output", "warming", "automations", "timezone", "worktree", "media", "formatter", "references", "providers", "policies"]) expect(ruleAt([key]).verified).toBe(true)
    expect(ruleAt(["providers", "x", "models", "y", "limit", "context"]).verified).toBe(true)
  })
  test("rules read from the 2.4.5 configuration code for the remaining sections", () => {
    // tool_output is read whole from the last document that sets it.
    expect(combine([{ tool_output: { max_lines: 10, max_bytes: 5 } }, { tool_output: { max_lines: 20 } }])).toEqual({ tool_output: { max_lines: 20 } })
    // media.image is configured field by field.
    expect(combine([{ media: { image: { max_width: 10, auto_resize: true } } }, { media: { image: { max_width: 20 } } }])).toEqual({ media: { image: { max_width: 20, auto_resize: true } } })
    // formatter: per name and field, environment by key; a boolean resets what came before.
    const a = { formatter: { prettier: { command: ["a"], environment: { A: "1" } } } }
    const b = { formatter: { prettier: { environment: { B: "2" } } } }
    expect(combine([a, b])).toEqual({ formatter: { prettier: { command: ["a"], environment: { A: "1", B: "2" } } } })
    expect(combine([a, { formatter: false }])).toEqual({ formatter: false })
    expect(combine([a, { formatter: false }, b])).toEqual(b)
    // providers: per provider and model, limits field by field.
    const p1 = { providers: { x: { name: "X", models: { m: { limit: { context: 10, output: 2 } } } } } }
    const p2 = { providers: { x: { models: { m: { limit: { output: 4 } } } } } }
    expect(combine([p1, p2])).toEqual({ providers: { x: { name: "X", models: { m: { limit: { context: 10, output: 4 } } } } } })
  })
  test("default and elsewhere states", () => {
    expect(provenance([{}, {}], 0, ["model"]).state).toBe("default")
    expect(provenance([{}, { model: "a/b" }], 0, ["model"]).state).toBe("elsewhere")
  })
})

describe("permissions", () => {
  test("matches as the server does", () => {
    expect(matches("git status", "git *")).toBe(true)
    expect(matches("git", "git *")).toBe(true)
    expect(matches("rm -rf x", "git *")).toBe(false)
    expect(matches("C:\\a\\b.env", "*.env")).toBe(true)
    expect(matches("SHELL", "shell")).toBe(true)
  })
  test("the last matching rule decides; no match asks", () => {
    const rules = [
      { action: "shell", resource: "*", effect: "ask" as const },
      { action: "shell", resource: "git *", effect: "allow" as const },
      { action: "shell", resource: "rm *", effect: "deny" as const },
    ]
    expect(evaluate(rules, "shell", "git log")).toEqual({ effect: "allow", index: 1 })
    expect(evaluate(rules, "shell", "rm x")).toEqual({ effect: "deny", index: 2 })
    expect(evaluate(rules, "shell", "ls")).toEqual({ effect: "ask", index: 0 })
    expect(evaluate(rules, "read", "x")).toEqual({ effect: "ask", index: -1 })
  })
  test("finds rules a later rule always beats", () => {
    expect(covers("*", "git *")).toBe(true)
    expect(covers("git *", "git status")).toBe(true)
    expect(covers("git status", "git *")).toBe(false)
    const findings = shadowed([
      { action: "shell", resource: "git *", effect: "allow" },
      { action: "shell", resource: "*", effect: "deny" },
      { action: "read", resource: "*", effect: "allow" },
      { action: "*", resource: "*", effect: "allow" },
    ])
    expect(findings).toEqual([
      { index: 0, by: 3, kind: "redundant" },
      { index: 1, by: 3, kind: "overridden" },
      { index: 2, by: 3, kind: "redundant" },
    ])
  })
})

describe("models", () => {
  test("keeps the spelling a file uses", () => {
    expect(parseModel("openai/gpt-5#high")).toEqual({ providerID: "openai", model: "gpt-5", variant: "high", form: "string" })
    expect(formatModel({ providerID: "a", model: "b/c", form: "string" })).toBe("a/b/c")
    expect(formatModel({ providerID: "a", model: "b", variant: "v", form: "object" })).toEqual({ providerID: "a", model: "b", variant: "v" })
    expect(parseModel("nonsense")).toBeUndefined()
  })
  test("availability", () => {
    const models = [{ providerID: "opencode", modelID: "big-pickle", name: "Big Pickle", variants: ["fast"] }]
    expect(availability(parseModel("opencode/big-pickle")!, models)).toBe("available")
    expect(availability(parseModel("opencode/nope")!, models)).toBe("unknown-model")
    expect(availability(parseModel("x/y")!, models)).toBe("unknown-provider")
    expect(availability(parseModel("opencode/big-pickle#slow")!, models)).toBe("unknown-variant")
  })
})

describe("secrets, history and diff", () => {
  test("service env values are all masked", () => {
    const { masked, secrets } = maskDocument({ port: 1, password: "pw", env: { FOO: "bar", OPENAI_API_KEY: "k" } }, SERVICE_SCHEMA)
    expect(masked).toEqual({ port: 1, password: "«hidden»", env: { FOO: "«hidden»", OPENAI_API_KEY: "«hidden»" } })
    expect([...secrets.values()].sort()).toEqual(["bar", "k", "pw"])
  })
  test("history keeps no credentials and rolls back only unchanged settings", () => {
    const changes = record({ share: "manual", providers: { a: { settings: { apiKey: "«hidden»" } } } }, { share: "auto", providers: { a: { settings: { apiKey: "new" } } } })
    expect(changes).toEqual([
      { path: ["share"], before: "manual", after: "auto" },
      { path: ["providers", "a", "settings", "apiKey"], secret: true },
    ])
    expect(sensitive(["mcp", "servers", "x", "environment", "FOO"])).toBe(true)
    const entry = { id: "1", at: 1, file: "f", kind: "save" as const, changes }
    expect(rollbackPlan(entry, { share: "auto" })).toEqual({ changes: [{ path: ["share"], value: "manual" }], conflicts: [], skipped: ["providers.a.settings.apiKey"] })
    expect(rollbackPlan(entry, { share: "disabled" }).conflicts).toEqual(["share"])
  })
  test("diff redacts credentials and shows context", () => {
    const before = '{\n  "a": 1,\n  "key": "sekrit-value",\n  "b": 2\n}\n'
    const after = '{\n  "a": 1,\n  "key": "sekrit-value",\n  "b": 3\n}\n'
    const lines = diffLines(redact(before, ["sekrit-value"]), redact(after, ["sekrit-value"]), 1)
    expect(lines.map((line) => line.text).join("\n")).not.toContain("sekrit")
    expect(lines.filter((line) => line.kind === "remove").map((line) => line.text)).toEqual(['  "b": 2'])
    expect(lines.filter((line) => line.kind === "add").map((line) => line.text)).toEqual(['  "b": 3'])
    expect(lines[0]?.kind).toBe("gap")
  })
  test("restart needs", () => {
    expect(appliesFor(["share", "plugins"], false)).toEqual([{ applies: "live", keys: ["share"] }, { applies: "desktop-relaunch", keys: ["plugins"] }])
    expect(appliesFor(["port"], true)).toEqual([{ applies: "service-restart", keys: ["port"] }])
  })
})

describe("list edits", () => {
  const one = '{\n  // c\n  "permissions": [ { "action": "shell", "resource": "git *", "effect": "allow" } ],\n}\n'
  const many = '{\n  "permissions": [\n    // first\n    { "action": "a", "resource": "*", "effect": "ask" },\n    { "action": "b", "resource": "*", "effect": "deny" },\n    {\n      "action": "c",\n      "resource": "*",\n      "effect": "allow"\n    }\n  ]\n}\n'
  const a = { action: "a", resource: "*", effect: "ask" }
  const b = { action: "b", resource: "*", effect: "deny" }
  const c = { action: "c", resource: "*", effect: "allow" }
  test("appending keeps the items already written, in the list's style", () => {
    const out = applyMinimal(one, [{ path: ["permissions"], value: [{ action: "shell", resource: "git *", effect: "allow" }, { action: "shell", resource: "rm *", effect: "deny" }] }])
    expect(out).toBe('{\n  // c\n  "permissions": [ { "action": "shell", "resource": "git *", "effect": "allow" }, { "action": "shell", "resource": "rm *", "effect": "deny" } ],\n}\n')
    const spread = applyMinimal(many, [{ path: ["permissions"], value: [a, b, c, a] }])
    expect(spread).toContain('    },\n    {\n      "action": "a",')
    expect(spread.startsWith(many.slice(0, many.lastIndexOf("    }")))).toBe(true)
  })
  test("removing and replacing touch one item; reordering replaces the list", () => {
    expect(applyMinimal(many, [{ path: ["permissions"], value: [a, c] }])).toBe(many.replace('    { "action": "b", "resource": "*", "effect": "deny" },\n', ""))
    expect(applyMinimal(many, [{ path: ["permissions"], value: [a, { ...b, resource: "x" }, c] }])).toBe(many.replace('"b", "resource": "*"', '"b", "resource": "x"'))
    expect(listSteps([a, b], [b, a])).toEqual([{ kind: "replace", index: 0, value: b }, { kind: "replace", index: 1, value: a }])
    expect(listSteps([a, b, c], [c, a])).toBeUndefined()
    expect(parseJsonc(applyMinimal(many, [{ path: ["permissions"], value: [c, a] }])).value).toEqual({ permissions: [c, a] })
  })
  test("a removed item takes the comment lines above it; other comments stay", () => {
    expect(applyMinimal(many, [{ path: ["permissions"], value: [b, c] }])).toBe(many.replace('    // first\n    { "action": "a", "resource": "*", "effect": "ask" },\n', ""))
    const tail = '{\n  "p": [\n    1, // about one\n    // about two\n    2\n  ]\n}\n'
    expect(applyMinimal(tail, [{ path: ["p"], value: [1] }])).toBe('{\n  "p": [\n    1 // about one\n  ]\n}\n')
    // A blank line separates a comment from the item below it, so that comment stays.
    const apart = '{\n  "p": [\n    // the list\n\n    1,\n    2\n  ]\n}\n'
    expect(applyMinimal(apart, [{ path: ["p"], value: [2] }])).toBe('{\n  "p": [\n    // the list\n\n    2\n  ]\n}\n')
  })
  test("reordering moves items with their comments", () => {
    const moved = applyMinimal(many, [{ path: ["permissions"], value: [b, c, a] }])
    expect(parseJsonc(moved).value).toEqual({ permissions: [b, c, a] })
    expect(moved).toBe('{\n  "permissions": [\n    { "action": "b", "resource": "*", "effect": "deny" },\n    {\n      "action": "c",\n      "resource": "*",\n      "effect": "allow"\n    },\n    // first\n    { "action": "a", "resource": "*", "effect": "ask" }\n  ]\n}\n')
    const line = '{ "p": [ 1, { "x": 2 }, 3 ] }'
    expect(applyMinimal(line, [{ path: ["p"], value: [3, 1, { x: 2 }] }])).toBe('{ "p": [ 3, 1, { "x": 2 } ] }')
    expect(applyMinimal(one, [{ path: ["permissions"], value: [] }])).toBe(one.replace(/\[ .* \]/, "[]"))
  })
  test("removing an added setting gives back the file as it was, neighbours unformatted", () => {
    // Found in the isolated Desktop: rolling back an added agent spread the one-line rule list over several lines.
    const added = one.replace("],\n}", '],\n  "agents": {\n    "build": {\n      "model": "opencode/big-pickle"\n    }\n  },\n}')
    expect(applyMinimal(added, [{ path: ["agents"], value: undefined }])).toBe(one)
    const noTrailing = '{\n  "a": [ 1, 2 ],\n  "b": { "c": 1 }\n}\n'
    expect(applyMinimal(noTrailing, [{ path: ["b"], value: undefined }])).toBe('{\n  "a": [ 1, 2 ]\n}\n')
    expect(applyMinimal(noTrailing, [{ path: ["a"], value: undefined }])).toBe('{\n  "b": { "c": 1 }\n}\n')
    expect(applyMinimal('{ "a": 1, "b": { "c": 1, "d": 2 } }', [{ path: ["b", "c"], value: undefined }])).toBe('{ "a": 1, "b": { "d": 2 } }')
    expect(applyMinimal('{ "a": 1, "b": 2 }', [{ path: ["b"], value: undefined }])).toBe('{ "a": 1 }')
    expect(applyMinimal(one, [{ path: ["absent"], value: undefined }])).toBe(one)
  })
})

describe("agent rules with unsaved changes", () => {
  const r = (action: string, resource: string, effect: "allow" | "ask" | "deny" = "allow") => ({ action, resource, effect })
  const builtin = [r("*", "*"), r("read", "*.env", "ask")]
  const restrict = [r("edit", ".git/*", "deny")]
  const g = [r("shell", "*", "ask")]
  const mine = [r("shell", "git *")]
  const agentRules = [r("webfetch", "*", "deny")]
  const list = [...builtin, ...g, ...mine, ...agentRules, ...restrict]
  test("the edited file's rules are replaced at their place", () => {
    const out = withDraft({ list, top: [g, mine], own: [[], agentRules], at: 1, draftTop: [...mine, r("shell", "rm *", "deny")], draftOwn: [] })!
    expect(out.map((item) => item.rule)).toEqual([...builtin, ...g, ...mine, r("shell", "rm *", "deny"), ...restrict])
    // Only the added rule is unsaved; the file's rules carry their position in the file.
    expect(out.filter((item) => item.origin !== "server").map((item) => [item.origin, item.position])).toEqual([
      ["saved", 0],
      ["draft", 1],
    ])
    // The removed agent rule (it was in the edited file) is gone; without changes the list is the server's.
    const same = withDraft({ list, top: [g, mine], own: [[], agentRules], at: 1, draftTop: mine, draftOwn: agentRules })!
    expect(same.map((item) => item.rule)).toEqual(list)
    expect(same.filter((item) => item.origin === "saved").length).toBe(2)
  })
  test("a file with no saved rules is placed next to the others; nothing to anchor on is undefined", () => {
    const out = withDraft({ list: [...builtin, ...g, ...agentRules, ...restrict], top: [g, []], own: [[], agentRules], at: 1, draftTop: [r("grep", "*")], draftOwn: [] })
    expect(out?.map((item) => item.rule)).toEqual([...builtin, ...g, r("grep", "*"), ...restrict])
    expect(withDraft({ list: builtin, top: [[]], own: [[]], at: 0, draftTop: [r("grep", "*")], draftOwn: [] })).toBeUndefined()
    expect(withDraft({ list, top: [[r("nope", "x")]], own: [[]], at: 0, draftTop: [], draftOwn: [] })).toBeUndefined()
  })
})

describe("labels", () => {
  test("generated labels keep acronyms in capitals", async () => {
    const { humanise } = await import("../src/gui/format")
    expect(humanise("mcp")).toBe("MCP")
    expect(humanise("url")).toBe("URL")
    expect(humanise("tool_output")).toBe("Tool Output")
    expect(humanise("pruneNotificationType")).toBe("Prune Notification Type")
    expect(humanise("lspServers")).toBe("LSP Servers")
  })
})

describe("setting search", () => {
  const schema = {
    type: "object",
    properties: {
      $schema: { type: "string" },
      share: { type: "string", description: "Control sharing behaviour between sessions" },
      compaction: {
        type: "object",
        description: "Conversation compaction",
        properties: {
          auto: { type: "boolean", description: "Compact automatically when the context is nearly full" },
          keep: { type: "object", properties: { tokens: { type: "integer", description: "Tokens kept after compaction" } } },
        },
      },
      agents: { type: "object", additionalProperties: { type: "object", properties: { prompt: { type: "string" } } } },
      mcp: {
        anyOf: [
          { type: "object", properties: { timeout: { type: "integer", description: "Request timeout" } } },
          { type: "null" },
        ],
      },
    },
  } as never
  const index = buildIndex(schema, (key) => key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, " "))
  test("indexes named settings, nested ones and union forms, but not the entries of a named map", () => {
    expect(index.map((entry) => entry.key)).toEqual(["share", "compaction", "compaction.auto", "compaction.keep", "compaction.keep.tokens", "agents", "mcp", "mcp.timeout"])
  })
  test("finds by name, raw key and description; names rank first", () => {
    expect(search(index, "tokens")[0]!.key).toBe("compaction.keep.tokens")
    expect(search(index, "compaction.keep")[0]!.key).toBe("compaction.keep")
    expect(search(index, "nearly full").map((entry) => entry.key)).toEqual(["compaction.auto"])
    expect(search(index, "timeout")[0]!.key).toBe("mcp.timeout")
    expect(search(index, "compaction").map((entry) => entry.key)[0]).toBe("compaction")
  })
  test("every word must match, and an empty query finds nothing", () => {
    expect(search(index, "tokens sharing")).toEqual([])
    expect(search(index, "  ")).toEqual([])
  })
})

describe("trace", () => {
  test("marks the last document that sets a value as the one in effect", () => {
    const roles = trace([{ model: "a/x" }, {}, { model: "b/y" }], ["model"]).map((item) => item.role)
    expect(roles).toEqual(["replaced", "unset", "wins"])
  })
  test("follows a whole-replaced group, whose later document hides the field", () => {
    const found = trace([{ experimental: { todo: true } }, { experimental: { other: 1 } }], ["experimental", "todo"])
    expect(found.map((item) => item.role)).toEqual(["replaced", "wins"])
    expect(found[1]!.value).toBeUndefined()
  })
  test("lists every document that adds to a list or a field-by-field group", () => {
    expect(trace([{ instructions: ["a"] }, { instructions: ["b"] }], ["instructions"]).map((item) => item.role)).toEqual(["adds", "adds"])
    expect(trace([{ compaction: { auto: true } }, { compaction: { auto: false } }], ["compaction", "auto"]).map((item) => item.role)).toEqual(["replaced", "wins"])
  })
})

describe("changed settings", () => {
  test("lists added, changed and removed settings by path; a list is one setting", () => {
    const saved = { model: "a/x", compaction: { auto: true, buffer: 1 }, instructions: ["a"] }
    const draft = { model: "a/x", compaction: { auto: false }, instructions: ["a", "b"], share: "auto" }
    expect(changedPaths(saved, draft)).toEqual([["compaction", "auto"], ["compaction", "buffer"], ["instructions"], ["share"]])
    expect(changedPaths(saved, saved)).toEqual([])
  })
  test("removing then restoring a setting is no change, whatever order the keys end up in", () => {
    const saved = { compaction: { auto: true, buffer: 1 }, plugins: [{ package: "a", options: { x: 1, y: 2 } }] }
    const restored = { plugins: [{ options: { y: 2, x: 1 }, package: "a" }], compaction: { buffer: 1, auto: true } }
    // The pending bar shows while `same` says the draft differs, and counts `changedPaths`: the two must agree.
    expect(same(restored, saved)).toBe(true)
    expect(changedPaths(saved, restored)).toEqual([])
    const entry = { id: "1", at: 1, file: "f", kind: "save" as const, changes: [{ path: ["plugins"], before: [], after: saved.plugins }] }
    expect(rollbackPlan(entry, restored).conflicts).toEqual([])
  })
})

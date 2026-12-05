/**
 * Minimal edits for lists. The shared JSONC editor (src/shared/core/jsonc-edit.ts) replaces a changed list whole,
 * which rewrites every item's formatting and the comments between items. Here a list whose items were only appended,
 * only removed, or replaced one for one is edited item by item, in the style the list already uses (items on one
 * line, or spread over several), so adding a permission rule leaves the other rules exactly as written. Any other list
 * change, and a list that is empty, falls back to the shared editor.
 */
import { type Node, parse, parseTree, findNodeAtLocation } from "jsonc-parser"
import { type Change, applyChanges } from "../shared/core/jsonc-edit"
import type { Json, JsonObject } from "../shared/core/options"

type Step = { readonly kind: "insert" | "replace"; readonly index: number; readonly value: Json } | { readonly kind: "remove"; readonly index: number }

const same = (a: Json | undefined, b: Json | undefined) => JSON.stringify(a) === JSON.stringify(b)

/** The item edits that turn `base` into `next`, or undefined when the change is not a simple one. */
export function listSteps(base: readonly Json[], next: readonly Json[]): Step[] | undefined {
  if (next.length >= base.length && base.every((item, index) => same(item, next[index]))) {
    return next.slice(base.length).map((value, offset) => ({ kind: "insert", index: base.length + offset, value }))
  }
  if (next.length < base.length) {
    // `next` must be `base` with some items taken out, the rest in the same order.
    const removed: number[] = []
    let at = 0
    base.forEach((item, index) => (at < next.length && same(item, next[at]) ? at++ : removed.push(index)))
    if (at !== next.length) return undefined
    return removed.reverse().map((index) => ({ kind: "remove", index }))
  }
  return next.flatMap((value, index) => (same(value, base[index]) ? [] : [{ kind: "replace" as const, index, value }]))
}

/** A value on one line, spaced as people write it: `{ "action": "shell", "effect": "ask" }`. */
export function inline(value: Json): string {
  if (Array.isArray(value)) return `[${value.map(inline).join(", ")}]`
  if (value && typeof value === "object") {
    const entries = Object.entries(value as JsonObject)
    return entries.length ? `{ ${entries.map(([key, item]) => `${JSON.stringify(key)}: ${inline(item)}`).join(", ")} }` : "{}"
  }
  return JSON.stringify(value)
}

const lineStart = (text: string, offset: number) => text.lastIndexOf("\n", offset - 1) + 1
const indentAt = (text: string, offset: number) => /^[ \t]*/.exec(text.slice(lineStart(text, offset)))![0]
const unitOf = (text: string) => {
  const match = /^([ \t]+)["/{[]/m.exec(text)
  return match ? (match[1]!.startsWith("\t") ? "\t" : " ".repeat(Math.min(8, match[1]!.length))) : "  "
}

/** An item written like `like` (the neighbour it goes next to): on one line, or spread over lines at `indent`. */
function render(text: string, value: Json, like: Node, indent: string, eol: string): string {
  const original = text.slice(like.offset, like.offset + like.length)
  if (!original.includes("\n")) return inline(value)
  return JSON.stringify(value, null, unitOf(text)).split("\n").join(eol + indent)
}

function edit(text: string, array: Node, step: Step, eol: string): string | undefined {
  const items = array.children ?? []
  if (step.kind === "replace") {
    const item = items[step.index]
    if (!item) return undefined
    return text.slice(0, item.offset) + render(text, step.value, item, indentAt(text, item.offset), eol) + text.slice(item.offset + item.length)
  }
  if (step.kind === "insert") {
    const last = items[items.length - 1]
    if (!last || step.index !== items.length) return undefined
    const end = last.offset + last.length
    let cursor = end
    while (/[ \t]/.test(text[cursor] ?? "")) cursor++
    const trailingComma = text[cursor] === ","
    const multiline = text.slice(array.offset, array.offset + array.length).includes("\n")
    const indent = indentAt(text, last.offset)
    const body = render(text, step.value, last, indent, eol)
    if (trailingComma) {
      const at = cursor + 1
      return text.slice(0, at) + (multiline ? `${eol}${indent}${body},` : ` ${body},`) + text.slice(at)
    }
    return text.slice(0, end) + (multiline && lineStart(text, last.offset) > array.offset ? `,${eol}${indent}${body}` : `, ${body}`) + text.slice(end)
  }
  const item = items[step.index]
  if (!item) return undefined
  if (items.length === 1) return text.slice(0, array.offset) + "[]" + text.slice(array.offset + array.length)
  const end = item.offset + item.length
  if (step.index < items.length - 1) {
    // Take the item and its comma; when it has lines of its own, take those whole lines.
    let cursor = end
    while (/[ \t]/.test(text[cursor] ?? "")) cursor++
    if (text[cursor] !== ",") return undefined
    cursor++
    const start = lineStart(text, item.offset)
    const ownLine = text.slice(start, item.offset).trim() === ""
    const newline = text.indexOf("\n", cursor)
    if (ownLine && newline >= 0 && text.slice(cursor, newline).trim() === "") return text.slice(0, start) + text.slice(newline + 1)
    while (/[ \t]/.test(text[cursor] ?? "")) cursor++
    return text.slice(0, item.offset) + text.slice(cursor)
  }
  // The last item: take it with the comma that leads to it.
  const previous = items[step.index - 1]!
  return text.slice(0, previous.offset + previous.length) + text.slice(end)
}

const valueAt = (value: unknown, path: readonly string[]): unknown =>
  path.reduce<unknown>((node, key) => (node && typeof node === "object" && !Array.isArray(node) ? (node as Record<string, unknown>)[key] : undefined), value)

/** Applies the changes to the file's text, editing lists item by item where that is possible. */
export function applyMinimal(text: string, list: readonly Change[]): string {
  const eol = text.includes("\r\n") ? "\r\n" : "\n"
  let out = text
  const rest: Change[] = []
  for (const change of list) {
    const current = out.trim() ? valueAt(parse(out, [], { allowTrailingComma: true }), change.path) : undefined
    const steps = Array.isArray(current) && current.length > 0 && Array.isArray(change.value) ? listSteps(current as Json[], change.value as Json[]) : undefined
    let edited: string | undefined = steps ? out : undefined
    for (const step of steps ?? []) {
      const tree = edited === undefined ? undefined : parseTree(edited, [], { allowTrailingComma: true, disallowComments: false })
      const array = tree ? findNodeAtLocation(tree, [...change.path]) : undefined
      edited = array?.type === "array" ? edit(edited!, array, step, eol) : undefined
      if (edited === undefined) break
    }
    // Check the result holds exactly the new list; otherwise let the shared editor replace it.
    if (edited !== undefined && same(valueAt(parse(edited, [], { allowTrailingComma: true }), change.path) as Json, change.value)) out = edited
    else rest.push(change)
  }
  return applyChanges(out, rest)
}

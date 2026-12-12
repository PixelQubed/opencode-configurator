/**
 * Minimal edits for lists. The shared JSONC editor (src/shared/core/jsonc-edit.ts) replaces a changed list whole,
 * which rewrites every item's formatting and the comments between items. Here a list whose items were only appended,
 * only removed, or replaced one for one is edited item by item, in the style the list already uses (items on one
 * line, or spread over several), so adding a permission rule leaves the other rules exactly as written. A removed item
 * takes the comment lines written right above it; a list that is only reordered has its items moved, each with its
 * comments. Any other list change, and a list that is empty, falls back to the shared editor.
 */
import { type Node, parse, parseTree, findNodeAtLocation } from "jsonc-parser"
import { type Change, applyChanges } from "../shared/core/jsonc-edit"
import { type Json, type JsonObject, sameJson } from "../shared/core/options"

type Step = { readonly kind: "insert" | "replace"; readonly index: number; readonly value: Json } | { readonly kind: "remove"; readonly index: number }

const same = (a: Json | undefined, b: Json | undefined) => sameJson(a, b)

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

const ownLine = (text: string, offset: number) => text.slice(lineStart(text, offset), offset).trim() === ""

/**
 * Where an item's text starts once the comment lines written directly above it are counted as its own: an item on a
 * line of its own takes the `//` (or one-line `/* … *\/`) lines right above it, up to a blank line, the previous
 * item or the list's opening bracket (`floor`).
 */
function extentStart(text: string, item: Node, floor: number): number {
  let start = lineStart(text, item.offset)
  if (!ownLine(text, item.offset)) return item.offset
  for (;;) {
    if (start === 0) return start
    const above = lineStart(text, start - 1)
    if (above < floor) return start
    const line = text.slice(above, start).trim()
    if (!(line.startsWith("//") || (line.startsWith("/*") && line.endsWith("*/")))) return start
    start = above
  }
}

/** The end of the line `offset` is on, or of the item before it, whichever bounds the comments of the next item. */
const floorAfter = (text: string, offset: number) => {
  const newline = text.indexOf("\n", offset)
  return newline < 0 ? text.length : newline + 1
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
    // Keep a same-line comment attached to the previous item, including its comma and spacing.
    const after = trailingComma ? cursor + 1 : end
    const comment = /^(?:[ \t]*(?:\/\/[^\r\n]*|\/\*[\s\S]*?\*\/))+/.exec(text.slice(after, array.offset + array.length))
    if (comment) {
      const separator = multiline ? eol + indent : " "
      return text.slice(0, end) + (trailingComma ? text.slice(end, after) : ",") + comment[0]
        + separator + body + (trailingComma ? "," : "") + text.slice(after + comment[0].length)
    }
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
  const previous = items[step.index - 1]
  const floor = previous ? floorAfter(text, previous.offset + previous.length) : array.offset + 1
  // An item on lines of its own goes with the comment lines written right above it.
  const start = extentStart(text, item, floor)
  if (step.index < items.length - 1) {
    // Take the item and its comma; when it has lines of its own, take those whole lines.
    let cursor = end
    while (/[ \t]/.test(text[cursor] ?? "")) cursor++
    if (text[cursor] !== ",") return undefined
    cursor++
    const newline = text.indexOf("\n", cursor)
    if (ownLine(text, item.offset) && newline >= 0 && text.slice(cursor, newline).trim() === "") return text.slice(0, start) + text.slice(newline + 1)
    while (/[ \t]/.test(text[cursor] ?? "")) cursor++
    return text.slice(0, item.offset) + text.slice(cursor)
  }
  // The last item: take it with the comma that leads to it.
  const previousEnd = previous!.offset + previous!.length
  if (ownLine(text, item.offset)) {
    // Its lines (and its comments) go, and the comma after the previous item; that item's own comment stays.
    let comma = previousEnd
    while (/[ \t]/.test(text[comma] ?? "")) comma++
    if (text[comma] !== ",") return undefined
    let cut = start
    if (text[cut - 1] === "\n") cut--
    if (text[cut - 1] === "\r") cut--
    if (cut <= comma) return text.slice(0, previousEnd) + text.slice(end)
    return text.slice(0, comma) + text.slice(comma + 1, cut) + text.slice(end)
  }
  return text.slice(0, previousEnd) + text.slice(end)
}

/** For a list whose items are only reordered: for each new position, the old index of its item; else undefined. */
export function permutation(base: readonly Json[], next: readonly Json[]): number[] | undefined {
  if (base.length !== next.length || base.length < 2) return undefined
  const used = new Set<number>()
  const order: number[] = []
  for (const item of next) {
    const index = base.findIndex((candidate, at) => !used.has(at) && same(candidate, item))
    if (index < 0) return undefined
    used.add(index)
    order.push(index)
  }
  return order
}

/**
 * Moves items, each with the comment lines above it, into a new order; the commas and anything else between items
 * stay where they are. Every item must be on lines of its own, or every item on the list's one line.
 */
function reorder(text: string, array: Node, order: readonly number[]): string | undefined {
  const items = array.children ?? []
  if (items.length !== order.length) return undefined
  const multiline = items.every((item) => ownLine(text, item.offset))
  if (!multiline && text.slice(array.offset, array.offset + array.length).includes("\n")) return undefined
  const slots = items.map((item, index) => {
    const previous = items[index - 1]
    const floor = previous ? floorAfter(text, previous.offset + previous.length) : array.offset + 1
    const start = multiline ? extentStart(text, item, floor) : item.offset
    return { start, end: item.offset + item.length }
  })
  if (slots.some((slot, index) => index > 0 && slot.start < slots[index - 1]!.end)) return undefined
  let out = text
  for (let index = slots.length - 1; index >= 0; index--) {
    const from = slots[order[index]!]!
    const slot = slots[index]!
    out = out.slice(0, slot.start) + text.slice(from.start, from.end) + out.slice(slot.end)
  }
  return out
}

const valueAt = (value: unknown, path: readonly string[]): unknown =>
  path.reduce<unknown>((node, key) => (node && typeof node === "object" && !Array.isArray(node) ? (node as Record<string, unknown>)[key] : undefined), value)

/** Whether only spaces, tabs and a line end follow `from`; returns the offset after that line end. */
function restOfLine(text: string, from: number): number | undefined {
  const newline = text.indexOf("\n", from)
  if (newline < 0 || text.slice(from, newline).trim() !== "") return undefined
  return newline + 1
}

/**
 * Removes one property, and only it. `jsonc-parser`'s `modify` re-formats the lines around a removal (a one-line list
 * in the previous property is spread over several lines), so a rollback that removes an added setting would not give
 * back the file as it was. A property on lines of its own loses those lines; otherwise the property and the comma
 * that separates it go. Returns undefined when the layout is not one of these (then the shared editor removes it).
 */
export function removeProperty(text: string, path: readonly string[]): string | undefined {
  const tree = parseTree(text, [], { allowTrailingComma: true, disallowComments: false })
  const property = tree ? findNodeAtLocation(tree, [...path])?.parent : undefined
  const parent = property?.parent
  if (property?.type !== "property" || parent?.type !== "object" || !parent.children) return undefined
  const siblings = parent.children
  const index = siblings.indexOf(property)
  const end = property.offset + property.length
  let cursor = end
  while (/[ \t]/.test(text[cursor] ?? "")) cursor++
  const comma = text[cursor] === ","
  const start = lineStart(text, property.offset)
  const ownLine = text.slice(start, property.offset).trim() === ""
  if (comma) {
    // Followed by its comma (a later property, or a trailing comma): take both.
    const after = restOfLine(text, cursor + 1)
    if (ownLine && after !== undefined) return text.slice(0, start) + text.slice(after)
    cursor++
    while (/[ \t]/.test(text[cursor] ?? "")) cursor++
    return text.slice(0, property.offset) + text.slice(cursor)
  }
  if (index === 0) return undefined
  // The last property without a trailing comma: take the comma that leads to it.
  const previous = siblings[index - 1]!
  let at = previous.offset + previous.length
  while (/[ \t]/.test(text[at] ?? "")) at++
  if (text[at] !== ",") return undefined
  const between = text.slice(at + 1, property.offset)
  if (between.trim() !== "") return undefined
  return text.slice(0, previous.offset + previous.length) + text.slice(end)
}

const without = (value: Json | undefined, path: readonly string[]): Json | undefined => {
  if (!path.length || !value || typeof value !== "object" || Array.isArray(value)) return value
  const [key, ...rest] = path as [string, ...string[]]
  if (!(key in value)) return value
  const copy = { ...(value as JsonObject) }
  if (rest.length) copy[key] = without(copy[key], rest) as Json
  else delete copy[key]
  return copy
}

/** Applies the changes to the file's text, editing lists item by item and removing properties where that is possible. */
export function applyMinimal(text: string, list: readonly Change[]): string {
  const eol = text.includes("\r\n") ? "\r\n" : "\n"
  let out = text
  const rest: Change[] = []
  for (const change of list) {
    if (change.value === undefined && change.path.length > 0 && out.trim()) {
      const before = parse(out, [], { allowTrailingComma: true }) as Json
      const removed = valueAt(before, change.path) === undefined ? out : removeProperty(out, change.path)
      // Check the result is the file without that property, and nothing else changed.
      if (removed !== undefined && same(parse(removed, [], { allowTrailingComma: true }) as Json, without(before, change.path))) {
        out = removed
        continue
      }
      rest.push(change)
      continue
    }
    const current = out.trim() ? valueAt(parse(out, [], { allowTrailingComma: true }), change.path) : undefined
    const steps = Array.isArray(current) && current.length > 0 && Array.isArray(change.value) ? listSteps(current as Json[], change.value as Json[]) : undefined
    let edited: string | undefined = steps ? out : undefined
    for (const step of steps ?? []) {
      const tree = edited === undefined ? undefined : parseTree(edited, [], { allowTrailingComma: true, disallowComments: false })
      const array = tree ? findNodeAtLocation(tree, [...change.path]) : undefined
      edited = array?.type === "array" ? edit(edited!, array, step, eol) : undefined
      if (edited === undefined) break
    }
    // Only reordered: move the items, with their comments, rather than rewriting the list.
    const order = !steps || steps.length > 1 ? (Array.isArray(current) && Array.isArray(change.value) ? permutation(current as Json[], change.value as Json[]) : undefined) : undefined
    if (order) {
      const tree = parseTree(out, [], { allowTrailingComma: true, disallowComments: false })
      const array = tree ? findNodeAtLocation(tree, [...change.path]) : undefined
      const moved = array?.type === "array" ? reorder(out, array, order) : undefined
      if (moved !== undefined) edited = moved
    }
    // Check the result holds exactly the new list; otherwise let the shared editor replace it.
    if (edited !== undefined && same(valueAt(parse(edited, [], { allowTrailingComma: true }), change.path) as Json, change.value)) out = edited
    else rest.push(change)
  }
  return applyChanges(out, rest)
}

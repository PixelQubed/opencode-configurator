/**
 * A line diff of a file before and after a save, for the change preview. Credentials are replaced by a placeholder in
 * both texts before comparing, so a preview never shows one, changed or not.
 */
import { MASK } from "../shared/core/options"
import type { DiffLine } from "../types"

/** Replaces every occurrence of each secret, as JSON writes it inside a string, with the placeholder. */
export function redact(text: string, secrets: Iterable<string>): string {
  let out = text
  const list = [...new Set(secrets)].filter((secret) => secret.length >= 3).sort((a, b) => b.length - a.length)
  for (const secret of list) out = out.split(JSON.stringify(secret).slice(1, -1)).join(MASK)
  return out
}

/** The changed lines with `context` unchanged lines around each change; runs of unchanged lines between become a gap. */
export function diffLines(before: string, after: string, context = 3): DiffLine[] {
  const a = before === "" ? [] : before.replace(/\r\n/g, "\n").split("\n")
  const b = after === "" ? [] : after.replace(/\r\n/g, "\n").split("\n")
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start++
  let endA = a.length
  let endB = b.length
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) (endA--, endB--)
  const middle = lcsDiff(a.slice(start, endA), b.slice(start, endB))
  const all: DiffLine[] = [...a.slice(0, start).map((text) => ({ kind: "same" as const, text })), ...middle, ...a.slice(endA).map((text) => ({ kind: "same" as const, text }))]
  const keep = all.map((line) => line.kind !== "same")
  const near = all.map((_, index) => keep.slice(Math.max(0, index - context), index + context + 1).some(Boolean))
  const out: DiffLine[] = []
  all.forEach((line, index) => {
    if (near[index]) out.push(line)
    else if (out[out.length - 1]?.kind !== "gap") out.push({ kind: "gap", text: "" })
  })
  return out
}

function lcsDiff(a: readonly string[], b: readonly string[]): DiffLine[] {
  // Config files are small; past this size the changed block is shown as removed then added.
  if (a.length * b.length > 250_000) return [...a.map((text) => ({ kind: "remove" as const, text })), ...b.map((text) => ({ kind: "add" as const, text }))]
  const table: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) table[i]![j] = a[i] === b[j] ? table[i + 1]![j + 1]! + 1 : Math.max(table[i + 1]![j]!, table[i]![j + 1]!)
  const out: DiffLine[] = []
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) (out.push({ kind: "same", text: a[i]! }), i++, j++)
    else if (table[i + 1]![j]! >= table[i]![j + 1]!) out.push({ kind: "remove", text: a[i++]! })
    else out.push({ kind: "add", text: b[j++]! })
  }
  while (i < a.length) out.push({ kind: "remove", text: a[i++]! })
  while (j < b.length) out.push({ kind: "add", text: b[j++]! })
  return out
}

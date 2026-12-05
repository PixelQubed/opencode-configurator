/**
 * Configuration history: each save records which settings changed, from what to what. A rollback is computed from
 * that record and applied as an ordinary minimal edit, and only when every setting it would restore still holds
 * the value the recorded save wrote. Anything else changed since, so the rollback is refused rather than guessed.
 *
 * Credentials are never kept: a change to a credential-like setting (or to anything inside `env`, `environment`
 * or `headers`) is recorded without its values and cannot be rolled back.
 */
import { type Change, changes } from "../shared/core/jsonc-edit"
import { type Json, MASK, hasPlaceholder, isSecret } from "../shared/core/options"
import type { HistoryChange, HistoryEntry } from "../types"
import { valueAt } from "./merge"

const SENSITIVE_CONTAINERS = new Set(["env", "environment", "headers"])

/** Whether a setting at this path must not be kept in history. */
export function sensitive(path: readonly string[], ...values: (Json | undefined)[]): boolean {
  if (path.some((key, index) => isSecret(key) || (index < path.length - 1 && SENSITIVE_CONTAINERS.has(key)))) return true
  return values.some((value) => value !== undefined && (value === MASK || hasPlaceholder(value) || containsSecretKey(value)))
}

function containsSecretKey(value: Json): boolean {
  if (!value || typeof value !== "object") return false
  if (Array.isArray(value)) return value.some(containsSecretKey)
  return Object.entries(value).some(([key, item]) => isSecret(key) || SENSITIVE_CONTAINERS.has(key) || containsSecretKey(item))
}

/** The history record of a change from `base` to `next` (both as the window held them, credentials masked). */
export function record(base: Json | undefined, next: Json | undefined): HistoryChange[] {
  return changes(base, next).map((change) => {
    const before = valueAt(base, change.path)
    const after = change.value
    if (sensitive(change.path, before, after)) return { path: change.path, secret: true }
    return { path: change.path, ...(before === undefined ? {} : { before }), ...(after === undefined ? {} : { after }) }
  })
}

export interface RollbackPlan {
  readonly changes: readonly Change[]
  /** Settings changed since the recorded save: the rollback is refused while there are any. */
  readonly conflicts: readonly string[]
  /** Credential changes that cannot be restored. */
  readonly skipped: readonly string[]
}

const same = (a: Json | undefined, b: Json | undefined) => JSON.stringify(a) === JSON.stringify(b)
const name = (path: readonly string[]) => path.join(".")

export function rollbackPlan(entry: HistoryEntry, current: Json | undefined): RollbackPlan {
  const out: Change[] = []
  const conflicts: string[] = []
  const skipped: string[] = []
  for (const change of entry.changes) {
    if (change.secret) {
      skipped.push(name(change.path))
      continue
    }
    if (!same(valueAt(current, change.path), change.after)) conflicts.push(name(change.path))
    else out.push({ path: change.path, value: change.before })
  }
  return { changes: out, conflicts, skipped }
}

/** Keeps the newest `limit` entries per file. */
export function trim(entries: readonly HistoryEntry[], limit = 30): HistoryEntry[] {
  const byFile = new Map<string, HistoryEntry[]>()
  for (const entry of [...entries].sort((a, b) => b.at - a.at)) {
    const list = byFile.get(entry.file) ?? []
    if (list.length < limit) list.push(entry)
    byFile.set(entry.file, list)
  }
  return [...byFile.values()].flat().sort((a, b) => b.at - a.at)
}

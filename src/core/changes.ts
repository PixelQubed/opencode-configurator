/**
 * The settings a draft changes relative to the saved file. Objects are compared setting by setting; a list or a scalar
 * is one setting. Pure.
 */
import type { Json, JsonObject } from "../shared/core/options"

const isObject = (value: Json | undefined): value is JsonObject => Boolean(value) && typeof value === "object" && !Array.isArray(value)

/** The path of every setting whose value differs between `saved` and `draft` (added, changed or removed). */
export function changedPaths(saved: Json | undefined, draft: Json | undefined, prefix: readonly string[] = []): string[][] {
  if (isObject(saved) && isObject(draft)) {
    return [...new Set([...Object.keys(saved), ...Object.keys(draft)])].flatMap((key) => changedPaths(saved[key], draft[key], [...prefix, key]))
  }
  return JSON.stringify(saved) === JSON.stringify(draft) ? [] : [[...prefix]]
}

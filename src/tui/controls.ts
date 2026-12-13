import type { Plugin } from "@opencode/plugin/tui"
import type { Field, Value } from "./settings"
import { text } from "./tabs"

type Dialog = Plugin.Context["ui"]["dialog"]

// Keep the public settings contract presentation-independent. A cancelled
// dialog, or one whose contributor went away, must never produce a write.
export async function pickValue(dialog: Pick<Dialog, "select" | "prompt">, field: Field,
  active: () => boolean): Promise<Value | undefined> {
  if (!active()) return
  const current = field.value ?? field.default
  const title = text(field.title)
  if (field.kind === "choice") {
    if (!field.options?.length) return
    const value = await dialog.select({
      title, current, placeholder: "Search options",
      options: field.options.map(o => ({ value: o.value, title: text(o.label),
        footer: o.value === field.default ? "Default" : undefined })),
    })
    if (active() && field.options.some(o => o.value === value)) return value
    return
  }
  if (field.kind === "boolean") return !current
  if (field.kind !== "text" && field.kind !== "number") return

  // OpenCode's prompt has no validation hook. Keep the attempted value on
  // retry and show the same error as the contributing plugin's own editor.
  let value = String(current ?? "")
  let description = text(field.help)
  while (active()) {
    const answer = await dialog.prompt({ title, description, value })
    if (!active() || answer === undefined) return
    const error = field.validate?.(answer)
    if (error) description = text(error)
    else if (field.kind === "number" && (!answer.trim() || !Number.isFinite(Number(answer)))) description = "Enter a number."
    else return field.kind === "number" ? Number(answer) : answer
    value = answer
  }
}

/**
 * The app's select, given plain keys. OpenCode Desktop 2.4.5 finds an option by building the CSS selector
 * `[data-key="<value>"]` from its value without escaping it, so a value holding a quotation mark (every enum value is
 * passed as JSON, `"manual"`) or a backslash (a Windows path) throws a DOMException when the list opens, and the page
 * goes blank. Every select on the page goes through this wrapper: the app sees only `o0`, `o1`…, and the page keeps
 * its own values.
 */
import type { Context } from "@opencode/plugin/gui"
import { type Choice, choiceOf, keyOf } from "./format"

export function Select<T extends string>(props: {
  ui: Context["ui"]
  label: string
  options: readonly Choice<T>[]
  value: T | undefined
  onChange: (value: T) => void
  placeholder?: string
  invalid?: boolean
  disabled?: boolean
  placement?: "bottom-start" | "bottom-end" | "top-start" | "top-end"
}) {
  const keyed = () => props.options.map((option, index) => ({ value: keyOf(index), label: option.label }))
  const current = () => {
    const index = props.value === undefined ? -1 : props.options.findIndex((option) => option.value === props.value)
    return index < 0 ? undefined : keyOf(index)
  }
  return (
    <props.ui.Select
      label={props.label}
      options={keyed()}
      value={current()}
      placeholder={props.placeholder}
      invalid={props.invalid}
      disabled={props.disabled}
      placement={props.placement}
      onChange={(key) => {
        const chosen = choiceOf(props.options, key)
        if (chosen) props.onChange(chosen.value)
      }}
    />
  )
}

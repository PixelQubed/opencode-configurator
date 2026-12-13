import { expect, test } from "bun:test"
import { pickValue } from "../src/tui/controls"
import type { Field } from "../src/tui/settings"

type Dialog = Parameters<typeof pickValue>[0]
const field: Field = { id: "theme", kind: "text", title: "Theme", help: "Choose a theme." }
const unused = async (): Promise<never> => { throw new Error("Unexpected dialog") }
const active = () => true

test("a toggle needs no dialog", async () => {
  const value = await pickValue({ select: unused, prompt: unused }, { ...field, kind: "boolean", default: true }, active)
  expect(value).toBe(false)
})

test("native choices preserve the current and default values, including false", async () => {
  const select: Dialog["select"] = async options => {
    expect<unknown>(options.current).toBe(true)
    expect<unknown>(options.options[0]).toEqual({ value: false, title: "Off", footer: "Default" })
    return options.options[0]?.value
  }
  const choice: Field = { ...field, kind: "choice", value: true, default: false,
    options: [{ label: "Off", value: false }, { label: "On", value: true }] }
  expect(await pickValue({ select, prompt: unused }, choice, active)).toBe(false)
  let live = true
  const unload: Dialog["select"] = async options => { live = false; return options.options[0]?.value }
  expect(await pickValue({ select: unload, prompt: unused }, choice, () => live)).toBeUndefined()
  expect(await pickValue({ select: async () => undefined, prompt: unused }, choice, active)).toBeUndefined()
})

test("validation reopens the prompt with the attempted value and the owner's error", async () => {
  let attempts = 0
  const prompt: Dialog["prompt"] = async options => {
    if (++attempts === 1) {
      expect(options.value).toBe("50")
      return "101"
    }
    expect(options.value).toBe("101")
    expect(options.description).toBe("Too large")
    return "65"
  }
  const number: Field = { ...field, kind: "number", value: 50,
    validate: value => Number(value) > 100 ? "Too large" : undefined }
  expect(await pickValue({ prompt, select: unused }, number, active)).toBe(65)
  expect(attempts).toBe(2)
})

test("blank numbers, cancellation and owner removal cannot commit input", async () => {
  const answers = ["", "NaN", undefined]
  const dialog = { prompt: async () => answers.shift(), select: unused }
  expect(await pickValue(dialog, { ...field, kind: "number" }, active)).toBeUndefined()
  expect(answers).toHaveLength(0)
  let live = true
  const prompt = async () => { live = false; return "unused" }
  expect(await pickValue({ prompt, select: unused }, field, () => live)).toBeUndefined()
  expect(await pickValue({ prompt: async () => "Custom Theme", select: unused }, field, active)).toBe("Custom Theme")
})

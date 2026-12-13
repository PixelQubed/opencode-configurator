import { expect, test } from "bun:test"
import type { Plugin } from "@opencode/plugin/tui"
import { claimSettings } from "../src/tui/command"

type Keymap = Plugin.Context["keymap"]
type Layer = ReturnType<Parameters<Keymap["layer"]>[0]>

test("leave an unrelated or absent settings command alone", () => {
  for (const commands of [[], [{ id: "third.party", slash: { name: "settings" } }]]) {
    const map = { commands: () => commands } as unknown as Keymap
    expect(claimSettings(map, () => {})).toBeUndefined()
  }
})

test("use one host command and restore its priority after forwarding fails", () => {
  const id = "opencode.settings"
  let layer: Layer | undefined
  let opened = 0
  function enabled() { return typeof layer?.enabled === "function" && layer.enabled() }
  const map = {
    commands: () => [{ id, slash: { name: "settings" }, title: "Open settings", palette: true }],
    layer: (factory: () => Layer) => { layer = factory() },
    dispatch: (name: string) => {
      expect(name).toBe(id)
      expect(enabled()).toBe(false)
      throw new Error("native command failed")
    },
  } as unknown as Keymap
  const forward = claimSettings(map, () => { opened++ })
  const command = layer?.commands?.[0]
  expect(command).toMatchObject({ id, palette: true, bind: false, slash: { name: "settings" } })
  expect(forward).toThrow("native command failed")
  expect(enabled()).toBe(true)
  command!.run()
  expect(opened).toBe(1)
})

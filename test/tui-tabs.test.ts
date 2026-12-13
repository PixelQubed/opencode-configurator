import { expect, test } from "bun:test"
import { fit, tabWindow } from "../src/tui/tabs"

test("the active tab stays on screen with complete neighbours at different terminal widths", () => {
  const labels = ["Appearance", "Provider Allowances", "Model", "Git Branch", "Telemetry Status",
    "Session Activity", "Context Window", "Session Tokens", "Session Cost"]
  for (const columns of [16, 28, 44, 58, 70, 104, 150, 230]) {
    for (const [active, title] of labels.entries()) {
      const visible = tabWindow(labels, active, columns)
      const arrows = (visible[0]!.index ? 2 : 0) + (visible.at(-1)!.index < labels.length - 1 ? 2 : 0)
      const used = visible.reduce((sum, tab) => sum + Bun.stringWidth(tab.title) + 3, arrows)
      expect(used).toBeLessThanOrEqual(columns)
      expect(visible.find(t => t.index === active)?.title).toBe(fit(title, columns - arrows - 3))
      if (columns >= 150) expect(visible.map(t => t.title)).toEqual(labels)
    }
  }
})

test("tabs respect graphemes, sanitise control sequences and allow an empty search", () => {
  expect(tabWindow([], -1, 80)).toEqual([])
  expect(fit("界面設置", 5)).toBe("界面…")
  expect(fit("e\u0301cole", 2)).toBe("e\u0301…")
  expect(fit("\x1b[31mWindow\x1b[0m\nTools", 32)).toBe("Window Tools")
  expect(tabWindow(["Scope", "配置", "Tools"], 1, 40)).toHaveLength(3)
})

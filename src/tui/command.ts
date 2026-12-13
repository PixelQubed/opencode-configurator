import type { Plugin } from "@opencode/plugin/tui"

// Reuse the host command ID so slash completion, the palette and configured
// shortcuts all resolve the same command. OpenTUI removes this layer on disposal.
export function claimSettings(keymap: Plugin.Context["keymap"], open: () => void) {
  const id = "opencode.settings"
  const original = keymap.commands().find(c => c.id === id && c.slash?.name === "settings")
  if (!original) return
  let forwarding = false
  keymap.layer(() => ({
    mode: "global", priority: 50, enabled: () => !forwarding,
    commands: [{
      ...original, bind: false, description: "Open Configurator",
      run: () => {
        if (forwarding) return false
        open()
      },
    }],
  }))
  // A command returned by commands() dispatches by ID. Calling its run()
  // directly would recurse. Exclude our layer for this synchronous dispatch.
  return () => {
    if (forwarding) return
    forwarding = true
    try { keymap.dispatch(id) } finally { forwarding = false }
  }
}

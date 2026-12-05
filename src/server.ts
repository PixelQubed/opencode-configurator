import { Plugin } from "@opencode/plugin"

/**
 * Server part. It runs nothing: reading and writing configuration happens in the Desktop app's main process (see
 * src/main). Its only job is to give the plugin a stable id, `configurator`, which the GUI part inherits wherever the
 * package is installed from.
 */
export default Plugin.define({
  id: "configurator",
  setup() {
    return
  },
})

/**
 * The bridge between the configurator's settings page and its main process. Results are JSON values typed by
 * src/types.ts. The window's Ipc client reserves `state` and `on`, so no method uses those names.
 */
import { Ipc } from "@opencode/plugin/gui"
import { Schema } from "effect"

const Edit = Schema.Struct({
  location: Schema.String,
  file: Schema.String,
  base: Schema.Json,
  value: Schema.Json,
  hash: Schema.String,
})

export const Configurator = Ipc.define({
  id: "configurator.main",
  methods: {
    /** Every configuration document for a location ("" for the global view), with diagnostics. Read-only. */
    snapshot: { input: Schema.Struct({ location: Schema.String }), output: Schema.Json },
    /** The diff and restart needs of a change, or why it would be refused. Writes nothing. */
    preview: { input: Edit, output: Schema.Json },
    save: { input: Edit, output: Schema.Json },
    history: { input: Schema.Struct({ file: Schema.String }), output: Schema.Json },
    rollback: { input: Schema.Struct({ location: Schema.String, file: Schema.String, id: Schema.String }), output: Schema.Json },
    /** Connects or disconnects an MCP server the server lists; changes the server's running state only. */
    mcpAction: { input: Schema.Struct({ location: Schema.String, name: Schema.String, action: Schema.Literals(["connect", "disconnect"]) }), output: Schema.Json },
  },
  events: {
    /** Something a window shows may have changed: a configuration file, or the server's view of it. */
    changed: Schema.Struct({ at: Schema.Number }),
  },
})

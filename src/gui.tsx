/**
 * The Desktop part: the Configuration settings page and a command to open it, and the main-process work that reads
 * and writes configuration files.
 */
import { Command, Plugin, SettingsPage, Style } from "@opencode/plugin/gui"
import { i18n } from "./i18n"
import { main } from "./main/index"
import { createModel } from "./gui/model"
import { ConfigurationPage } from "./gui/page"
import { styles } from "./gui/styles"

const PAGE = "configurator"

export default Plugin.define({
  i18n,
  setup(ctx) {
    const model = createModel(ctx)
    ctx.add(Style, styles)
    ctx.add(SettingsPage, (): SettingsPage => ({
      id: PAGE,
      title: ctx.t("title"),
      icon: "sliders",
      entries: [
        { id: "general", title: ctx.t("entry.general"), keywords: "config configuration opencode.json settings share update username" },
        { id: "agents", title: ctx.t("entry.agents"), keywords: "agent model provider variant reasoning default_agent" },
        { id: "permissions", title: ctx.t("entry.permissions"), keywords: "permission rule allow deny ask shell edit read" },
        { id: "mcp", title: ctx.t("entry.mcp"), keywords: "mcp server tools timeout" },
        { id: "diagnostics", title: ctx.t("entry.diagnostics"), keywords: "diagnostics invalid ignored conflict unavailable" },
      ],
      render: (view) => <ConfigurationPage ctx={ctx} model={model} target={view.target} />,
    }))
    ctx.add(Command, (): Command => ({
      id: "open",
      title: ctx.t("command.open"),
      description: ctx.t("command.description"),
      keywords: "config configuration settings opencode.json permissions agents mcp compaction",
      section: "navigation",
      run: () => ctx.layout.settings(PAGE),
    }))
  },
  main,
})

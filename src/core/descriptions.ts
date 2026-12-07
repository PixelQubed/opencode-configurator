/**
 * Readable names, descriptions, examples and documentation links for the settings of OpenCode 2.4.5.
 *
 * The server's OpenAPI document drops almost every description its configuration schema carries, so the page would
 * otherwise show a bare key. The text here comes from three sources, in this order: OpenCode's own schema annotations
 * (read from the 2.4.5 server code), the reference at opencode.ai/docs, and the 2.4.5 code itself where it fixes a
 * default (`tool_output`, `media.image`, `compaction`, provider timeouts). All three belong to the OpenCode
 * project, which is MIT-licensed; most text is reworded, and THIRD_PARTY_NOTICES.md carries the credit and licence.
 *
 * A description the running server does publish always wins, so a newer server's wording replaces these. Settings this
 * table does not know keep whatever the server says; a test checks that every 2.4.5 setting has a description.
 *
 * Paths are written as in the file, with `*` for any name of a named collection (an agent, a provider, a model) and
 * without list positions (`permissions.effect`). A path starting `**.` matches that ending anywhere.
 */
import type { JsonSchema } from "../shared/core/options"

export interface Note {
  /** Description. */
  readonly d: string
  /** A typical value for a typed field, shown as its example and placeholder. */
  readonly e?: string
  /** For a map: a typical name for a new entry. */
  readonly k?: string
  /** A readable name, where the key does not read well. */
  readonly t?: string
  /** Readable names for enum values; the values themselves are what is written. */
  readonly labels?: Readonly<Record<string, string>>
  /** Deprecated by OpenCode. */
  readonly dep?: boolean
}

export const DOCS_ROOT = "https://opencode.ai/docs/"

const OFF_IN_RELEASES = "Off by default in releases."

const NOTES: Readonly<Record<string, Note>> = {
  $schema: { t: "Schema", d: "The address of a JSON schema, so text editors can check and complete this file. OpenCode's is https://opencode.ai/config.json.", e: "https://opencode.ai/config.json" },
  shell: { d: "The shell the terminal and the shell tool run commands in. Without it, the system's default shell is used.", e: "/bin/zsh" },
  model: { d: "The model used when neither the session nor its agent chooses one, written as provider/model.", e: "anthropic/claude-sonnet-5-5" },
  "**.model.providerID": { t: "Provider ID", d: "The provider's ID, as in the first part of provider/model.", e: "anthropic" },
  "**.model.model": { t: "Model ID", d: "The model's ID at that provider.", e: "claude-sonnet-5-5" },
  "**.model.variant": { d: "One of the model's variants, such as a reasoning effort.", e: "high" },
  default_agent: { d: "The primary agent a session uses when it does not choose one, such as build or plan.", e: "build" },
  update: {
    d: "Whether OpenCode checks for updates: not at all, notify you when one is available (the default), or install it automatically. An update installed automatically applies once the server restarts. Read from global configuration only; a project's value is ignored.",
    labels: { disable: "Off", notify: "Notify", auto: "Install automatically" },
  },
  share: { d: "Whether sessions can be shared: only when you choose to, automatically, or never.", labels: { manual: "Manual", auto: "Automatic", disabled: "Disabled" } },
  enterprise: { d: "Your organisation's own sharing service, if it runs one." },
  "enterprise.url": { t: "URL", d: "The address of your organisation's sharing service.", e: "https://share.example.com" },
  username: { d: "Your user name, shown in conversations and used as your telemetry identity.", e: "Lily" },
  timezone: { t: "Time zone", d: "The IANA time zone that schedules and automations use. Defaults to the server's local time zone.", e: "Europe/London" },
  automations: { d: "Run prompts, shell commands or Code Mode actions on a timer, on a cron schedule, or when a connected MCP server reports an event. On by default; turn it off to disable them." },

  permissions: { d: "Ordered rules that allow, deny or ask before an agent uses a tool on a matching resource. The last rule that matches decides, and an action no rule matches is asked about. Every file's rules are joined in reading order, then each agent adds its own." },
  "**.permissions.action": { d: "The tool or permission the rule applies to, such as shell, edit, read or external_directory. * matches any.", e: "shell" },
  "**.permissions.resource": { d: "What the tool acts on: a command, a path or another resource, with * as a wildcard.", e: "git push *" },
  "**.permissions.effect": { d: "Allow it, deny it, or ask each time.", labels: { allow: "Allow", ask: "Ask", deny: "Deny" } },
  policies: { d: "Ordered statements that allow or deny the use of providers, tools, MCP servers, skills, plugins and web search. Unlike permission rules, they cannot be answered at run time. The last matching statement decides, and every file's statements are joined in reading order." },
  "**.policies.action": { d: "What the statement controls, such as provider.use, tool.use or mcp.use." },
  "**.policies.resource": { d: "The provider, tool, server, skill or plugin it applies to, with * as a wildcard. For tool.use, name the tool first, as in shell:git push *.", e: "anthropic" },
  "**.policies.effect": { d: "Allow or deny it.", labels: { allow: "Allow", deny: "Deny" } },

  agents: { k: "reviewer", d: "Changes to the built-in agents, and agents of your own with their own model, prompt, mode and permissions." },
  "agents.*.model": { d: "The model this agent uses, written as provider/model, optionally with #variant.", e: "openai/gpt-5#high" },
  "agents.*.request": { d: "Extra headers and body fields sent with this agent's model requests." },
  "agents.*.request.headers": { d: "HTTP headers added to this agent's model requests.", k: "X-Team", e: "platform" },
  "agents.*.request.body": { d: "Fields added to the body of this agent's model requests, as JSON.", e: '{ "temperature": 0.2 }' },
  "agents.*.system": { t: "System prompt", d: "The instructions this agent follows in every session.", e: "Focus on correctness, security and missing tests." },
  "agents.*.description": { d: "What the agent is for. Other agents read it to decide when to hand work to it.", e: "Reviews changes without editing files" },
  "agents.*.mode": { d: "A primary agent can run a session, and a subagent is only started by another agent. Choose Both to allow either.", labels: { subagent: "Subagent", primary: "Primary", all: "Both" } },
  "agents.*.hidden": { d: "Leave the agent out of pickers and autocomplete. It can still be started by name or by another agent." },
  "agents.*.color": { t: "Colour", d: "The agent's colour in the interface, as a hex colour.", e: "#7C3AED" },
  "agents.*.steps": { d: "The most model steps the agent takes in one turn. At the limit it must answer without calling tools.", e: "25" },
  "agents.*.disabled": { d: "Remove the agent, including a built-in one." },
  "agents.*.permissions": { d: "Rules for this agent only, checked after the top-level rules." },

  snapshots: { d: "Take snapshots of the project's files so changes can be undone and reverted." },
  watcher: { d: "The file watcher that notices changes in the project." },
  "watcher.ignore": { d: "Files and folders, as glob patterns, whose changes are ignored.", e: "dist/**" },
  formatter: { t: "Formatters", k: "prettier", d: "Format files after the write, edit or patch tools change them. On enables the built-in formatters; named entries add or change one." },
  "formatter.*.disabled": { d: "Turn this formatter off." },
  "formatter.*.command": { d: "The command to run, one item per argument. $FILE stands for the file being formatted.", e: "$FILE" },
  "formatter.*.environment": { t: "Environment variables", d: "Environment variables the formatter runs with.", k: "NODE_ENV", e: "production" },
  "formatter.*.extensions": { d: "The file extensions it formats, each with its dot.", e: ".ts" },
  lsp: { t: "Language servers", k: "rust", d: "Language servers (LSP) that give agents diagnostics and code navigation. On enables the built-in servers; named entries add, change or turn one off." },
  "lsp.*.disabled": { d: "Turn this language server off." },
  "lsp.*.command": { d: "The command that starts the server, one item per argument.", e: "--stdio" },
  "lsp.*.extensions": { d: "The file extensions the server handles, each with its dot.", e: ".rs" },
  "lsp.*.env": { t: "Environment variables", d: "Environment variables the server starts with.", k: "RUST_LOG", e: "info" },
  "lsp.*.initialization": { t: "Initialisation options", d: "Options sent to the server when it starts (its initializationOptions), as JSON.", e: '{ "preferences": {} }' },
  media: { d: "How images are prepared before they are sent to a model." },
  "media.image": { d: "Limits for images the read tool loads." },
  "media.image.auto_resize": { t: "Resize automatically", d: "Shrink an image beyond these limits instead of rejecting it. On by default." },
  "media.image.max_width": { t: "Maximum width", d: "The widest image sent, in pixels. Defaults to 2000.", e: "2000" },
  "media.image.max_height": { t: "Maximum height", d: "The tallest image sent, in pixels. Defaults to 2000.", e: "2000" },
  "media.image.max_base64_bytes": { t: "Maximum encoded size", d: "The largest image sent once encoded, in bytes. Defaults to 5242880 (5 MiB).", e: "5242880" },
  tool_output: { d: "How much of a tool's result is kept for the model." },
  "tool_output.max_lines": { t: "Maximum lines", d: "Lines kept from a tool result. Defaults to 2000.", e: "2000" },
  "tool_output.max_bytes": { t: "Maximum bytes", d: "Bytes kept from a tool result. Defaults to 51200 (50 KiB).", e: "51200" },

  mcp: { t: "MCP", d: "Model Context Protocol servers, which give agents tools, prompts and resources from other programs." },
  "mcp.timeout": { t: "Timeouts", d: "Time limits for every MCP server defined in configuration files. A server's own timeouts override them." },
  "**.timeout.startup": { d: "Milliseconds allowed to start and initialise the server.", e: "30000" },
  "**.timeout.catalog": { t: "Discovery", d: "Milliseconds to wait for discovery requests such as tools/list and prompts/list.", e: "10000" },
  "**.timeout.execution": { d: "Milliseconds to wait for a tool or prompt to finish.", e: "120000" },
  "mcp.servers": { t: "Servers", k: "playwright", d: "The MCP servers to start or connect to, by name." },
  "mcp.servers.*.type": { d: "Local starts a program on this computer; Remote connects to a server over HTTP.", labels: { local: "Local", remote: "Remote" } },
  "mcp.servers.*.command": { d: "The program and its arguments, one item per argument.", e: "@playwright/mcp" },
  "mcp.servers.*.cwd": { t: "Working folder", d: "The folder the server runs in. A relative path starts from the workspace.", e: "./tools" },
  "mcp.servers.*.environment": { t: "Environment variables", d: "Environment variables the server starts with. {env:NAME} passes one of yours on without writing it here.", k: "API_TOKEN", e: "{env:API_TOKEN}" },
  "mcp.servers.*.disabled": { d: "Keep the server in the file without starting or connecting to it." },
  "mcp.servers.*.codemode": { t: "Code Mode", d: "Offer this server's tools through Code Mode. On by default." },
  "mcp.servers.*.timeout": { t: "Timeouts", d: "Time limits for this server, overriding the shared MCP timeouts." },
  "mcp.servers.*.protocol": { d: "Which revision of the MCP protocol to speak.", labels: { auto: "Automatic", legacy: "Legacy" } },
  "mcp.servers.*.pool": { t: "Shared connection", d: "Share one connection to this server across every folder that configures it identically. Off by default." },
  "mcp.servers.*.url": { t: "URL", d: "The server's address.", e: "https://mcp.example.com/mcp" },
  "mcp.servers.*.headers": { d: "HTTP headers sent with every request, such as an authorisation token. {env:NAME} keeps the value out of this file.", k: "X-API-Key", e: "{env:MCP_API_KEY}" },
  "mcp.servers.*.oauth": { t: "OAuth", d: "How OpenCode signs in to the server. Off turns sign-in off; settings give fixed client details instead of registering a client." },
  "mcp.servers.*.oauth.client_id": { t: "Client ID", d: "The OAuth client ID, for servers that do not register clients themselves.", e: "opencode" },
  "mcp.servers.*.oauth.client_secret": { t: "Client secret", d: "The OAuth client secret, if the client has one. {env:NAME} keeps it out of this file.", e: "{env:MCP_CLIENT_SECRET}" },
  "mcp.servers.*.oauth.scope": { d: "The OAuth scopes to ask for, separated by spaces.", e: "read write" },
  "mcp.servers.*.oauth.callback_port": { d: "The local port the sign-in returns to.", e: "19876" },
  "mcp.servers.*.oauth.redirect_uri": { t: "Redirect URI", d: "The redirect address registered for the client.", e: "http://127.0.0.1:19876/callback" },
  "mcp.servers.*.oauth.auth_server_metadata_url": { t: "Authorisation server metadata URL", d: "The address of the authorisation server's metadata document, for servers that do not name their authorisation server.", e: "https://auth.example.com/.well-known/oauth-authorization-server" },

  compaction: { d: "How a long conversation is summarised so it fits the model's context window." },
  "compaction.auto": { t: "Automatic", d: "Summarise automatically as the context window fills. On by default." },
  "compaction.background": { d: "Write the summary in the background as the session nears automatic compaction, so it is ready when needed. On by default. A summary that is never used still costs tokens." },
  "compaction.keep": { d: "How much recent conversation stays word for word after a summary." },
  "compaction.keep.tokens": { d: "Tokens of recent conversation kept after a summary. Defaults to 15000.", e: "15000" },
  "compaction.buffer": { d: "Room kept free below the model's context window before automatic compaction, as a share of the window from 1% to 99% (20% compacts at 80% full), or as a number of tokens.", e: "20%" },
  skills: { d: "More folders or URLs to find agent skills in, besides those OpenCode finds itself.", e: "./team-skills" },
  commands: { k: "review", d: "Your own slash commands: named prompt templates." },
  "commands.*.template": { d: "The prompt the command sends. $ARGUMENTS stands for what is typed after the command.", e: "Review $ARGUMENTS for correctness and missing tests." },
  "commands.*.description": { d: "What the command does, shown in the list of commands.", e: "Review the current changes" },
  "commands.*.agent": { d: "The agent that runs the command.", e: "plan" },
  "commands.*.model": { d: "The model the command runs with, written as provider/model.", e: "openai/gpt-5" },
  "commands.*.subagent": { d: "Run the command as a subagent, so its work does not fill the current session." },
  "commands.*.subtask": { d: "The old name of Subagent.", dep: true },
  instructions: { d: "More instruction files, glob patterns or HTTP(S) URLs, loaded with the AGENTS.md files OpenCode finds.", e: "CONTRIBUTING.md" },
  references: { k: "docs", d: "Local folders or Git repositories available to agents as named supporting context." },
  "references.*.repository": { d: "The Git repository, as owner/name or a URL.", e: "Effect-TS/effect" },
  "references.*.branch": { d: "The branch to read.", e: "main" },
  "references.*.description": { d: "What the reference holds, so agents know when to look in it.", e: "Product behaviour and terminology" },
  "references.*.hidden": { d: "Leave the reference out of the list agents are given." },
  "references.*.path": { d: "The local folder.", e: "../product-docs" },
  websearch: { t: "Web search", d: "Which provider web searches use. Off turns web search off." },
  "websearch.provider": { d: "A web search provider's ID, or Random to use any available provider until it is rate limited.", e: "exa" },
  plugins: { d: "Plugins to load, by package name or local path. Use the settings form when a plugin takes options." },
  "plugins.package": { d: "The plugin's npm package or a local path.", e: "opencode-example-plugin" },
  "plugins.options": { d: "Options passed to the plugin, as JSON.", e: '{ "enabled": true }' },
  worktree: { d: "Where new worktrees are created." },
  "worktree.directory": { t: "Folder", d: "The folder new worktrees are created in. A relative path starts from the project's main checkout.", e: "../worktrees" },
  warming: { d: "Keep recently active sessions' prompt caches warm with small model requests. Off by default; On warms just before each model's cache expires, for up to 30 minutes." },
  "warming.prompt": { d: "The prompt each keep-alive request sends.", e: "Do not perform any work. Reply with exactly: OK" },
  "**.warming.interval": { d: "Idle time between keep-alive requests, such as 4 minutes, or auto (the default) for 90% of the model's cache lifetime.", e: "4 minutes" },
  "**.warming.duration": { d: "How long after the last request to keep warming, such as 30 minutes (the default).", e: "30 minutes" },

  providers: { k: "openai", d: "Model providers: credentials, addresses and request settings, and models you add or change." },
  "providers.*.canonical": { d: "The provider ID requests are made as, when this entry's name differs from it.", e: "openai" },
  "providers.*.name": { d: "The name shown for the provider.", e: "Company gateway" },
  "providers.*.env": { t: "Key variables", d: "Environment variables that can hold the provider's API key.", e: "COMPANY_API_KEY" },
  "providers.*.package": { d: "The package that talks to the provider, for providers OpenCode does not know.", e: "@opencode/ai/providers/openai-compatible" },
  "providers.*.compatibility": { d: "Adjustments for providers whose API differs from what OpenCode expects. Leave them unset unless requests fail." },
  "providers.*.models.*.compatibility": { d: "Adjustments for this model; they override the provider's." },
  "**.compatibility.reasoningField": { d: "The response field that carries the model's reasoning.", e: "reasoning_content" },
  "**.compatibility.requireReasoning": { d: "Send the model's earlier reasoning back with each request. Assumed for DeepSeek and whenever a reasoning field is set." },
  "**.compatibility.maxTokensField": { t: "Output limit field", d: "The request field that sets the output limit." },
  "**.compatibility.requireFinishReason": { d: "Expect every response to end with a finish reason. On by default." },
  "**.compatibility.requireAssistantAfterTool": { d: "Add an assistant message after tool results, for APIs that do not accept a user message straight after them." },
  "**.compatibility.supportsPromptCacheKey": { d: "The API accepts a prompt cache key, which improves cache hits." },
  "**.compatibility.streamUsage": { d: "Ask for token usage in streamed responses. On by default." },
  "**.compatibility.cacheFormat": { d: "Mark prompt cache points the way this provider expects.", labels: { anthropic: "Anthropic", alibaba: "Alibaba" } },
  "**.compatibility.requireSignature": { d: "Reasoning must carry the provider's signature to be sent back. Turned on by itself when a provider rejects unsigned reasoning." },
  "**.compatibility.supportsThinkingBlockBinding": { d: "The model can tie reasoning blocks to the tool calls they led to. Worked out from the model version when unset." },
  "**.compatibility.supportsEffortUpdates": { d: "The model accepts a change of reasoning effort partway through a conversation." },
  "**.compatibility.supportsSystemUpdates": { d: "The model accepts a change of system prompt partway through a conversation." },
  "**.compatibility.mediaInput": { d: "How images and files are passed to the model." },
  "providers.*.settings": { d: "Request settings for every model of this provider, and any option the provider's package accepts, such as apiKey or baseURL." },
  "providers.*.models.*.settings": { d: "Request settings for this model; they override the provider's." },
  "providers.*.models.*.variants.settings": { d: "Request settings for this variant; they override the model's." },
  "**.settings.timeout": { d: "Milliseconds a whole request may take, or off for no limit.", e: "600000" },
  "**.settings.headerTimeout": { t: "Header timeout", d: "Milliseconds to wait for the response to start. Defaults to 300000, or 600000 for Gemini and DeepSeek models.", e: "300000" },
  "**.settings.chunkTimeout": { t: "Chunk timeout", d: "Milliseconds allowed between streamed chunks before the request is abandoned. Defaults to 900000.", e: "900000" },
  "**.settings.compaction": { d: "How conversations with these models are compacted." },
  "**.settings.compaction.type": { d: "Summary: OpenCode writes the summary itself.", labels: { summary: "Summary" } },
  "**.settings.cache": { d: "Prompt caching for these models." },
  "**.cache.ttl": { t: "Cache lifetime", d: "How long the provider keeps a prompt cache, such as 5m or 1h.", e: "1h" },
  "**.cache.warming": { d: "Keep these models' caches warm. Overrides the top-level Warming setting." },
  "**.settings.transport": { d: "How requests are sent: over HTTP, or over a session WebSocket where the provider offers one.", labels: { http: "HTTP", websocket: "WebSocket" } },
  "**.settings.encoding": { d: "Compression of request bodies.", labels: { none: "None" } },
  "**.settings.tls": { t: "Client certificate", d: "A client certificate, for providers that require mutual TLS." },
  "**.tls.cert": { t: "Certificate", d: "The PEM client certificate, usually {file:/path/to/client.pem}.", e: "{file:~/.certs/client.pem}" },
  "**.tls.key": { t: "Private key", d: "The PEM private key, usually {file:/path/to/client.key}.", e: "{file:~/.certs/client.key}" },
  "**.tls.passphrase": { d: "The passphrase of an encrypted private key.", e: "{env:TLS_PASSPHRASE}" },
  "providers.*.headers": { d: "HTTP headers sent with every request to this provider.", k: "X-Organisation", e: "{env:ORG_ID}" },
  "providers.*.body": { d: "Fields added to the body of every request to this provider, as JSON.", e: '{ "store": false }' },
  "providers.*.models": { k: "gpt-6.1-sol-custom", d: "Models to add to the provider or change, by the name you use for them." },
  "providers.*.models.*.modelID": { t: "Model ID", d: "The provider's own ID for the model, when the name you use differs.", e: "gpt-6.1-sol" },
  "providers.*.models.*.type": { d: "What kind of model it is. Chat is the usual kind." },
  "providers.*.models.*.family": { d: "The model family, such as claude or gpt. Some defaults depend on it.", e: "gpt" },
  "providers.*.models.*.name": { d: "The name shown in model pickers.", e: "GPT-6.1 Sol Custom" },
  "providers.*.models.*.releaseDate": { d: "The release date, as YYYY-MM-DD or YYYY-MM.", e: "2026-05" },
  "providers.*.models.*.package": { d: "The package that talks to this model, when it differs from the provider's.", e: "@opencode/ai/providers/openai-compatible" },
  "providers.*.models.*.headers": { d: "HTTP headers sent with every request to this model.", k: "X-Feature", e: "beta" },
  "providers.*.models.*.body": { d: "Fields added to the body of every request to this model, as JSON.", e: '{ "store": false }' },
  "providers.*.models.*.capabilities": { d: "What the model can do. OpenCode uses this to decide which tools and inputs to offer." },
  "**.capabilities.tools": { d: "The model can call tools." },
  "**.capabilities.freeform": { t: "Free-form tools", d: "Tools the model may call with free-form text instead of JSON." },
  "**.capabilities.input": { d: "The kinds of input it accepts, such as text, image or pdf.", e: "image" },
  "**.capabilities.output": { d: "The kinds of output it produces, such as text or image.", e: "text" },
  "**.capabilities.temperature": { d: "The model accepts a temperature setting." },
  "**.capabilities.reasoning": { d: "Whether the model reasons, and how its reasoning can be controlled." },
  "**.reasoning.supported": { d: "Whether the model reasons." },
  "**.reasoning.toggle": { d: "Reasoning can be turned on and off." },
  "**.reasoning.effort": { d: "The effort levels it accepts, such as low, medium and high.", e: "high" },
  "**.reasoning.budget": { d: "The range of reasoning budgets it accepts, in tokens." },
  "**.budget.min": { t: "Minimum", d: "The smallest reasoning budget, in tokens.", e: "1024" },
  "**.budget.max": { t: "Maximum", d: "The largest reasoning budget, in tokens.", e: "32000" },
  "providers.*.models.*.variants": { d: "Named variants of the model with their own settings, such as reasoning efforts. Chosen as provider/model#variant." },
  "providers.*.models.*.variants.id": { t: "Name", d: "The variant's name.", e: "high" },
  "providers.*.models.*.variants.headers": { d: "HTTP headers sent with requests to this variant.", k: "X-Feature", e: "beta" },
  "providers.*.models.*.variants.body": { d: "Fields added to the body of requests to this variant, as JSON.", e: '{ "reasoning_effort": "high" }' },
  "providers.*.models.*.cost": { d: "Prices in US dollars per million tokens, used to show what sessions cost. A list gives prices by context size." },
  "**.cost.tier": { d: "The context size from which these prices apply." },
  "**.cost.tier.type": { d: "Tiers are set by context size.", labels: { context: "Context size" } },
  "**.cost.tier.size": { d: "Tokens of context from which this tier applies.", e: "200000" },
  "**.cost.input": { d: "US dollars per million input tokens.", e: "3" },
  "**.cost.output": { d: "US dollars per million output tokens.", e: "15" },
  "**.cost.cache": { d: "Prices for cached input." },
  "**.cost.cache.read": { d: "US dollars per million tokens read from the cache.", e: "0.3" },
  "**.cost.cache.write": { d: "US dollars per million tokens written to the cache.", e: "3.75" },
  "providers.*.models.*.disabled": { d: "Hide this model." },
  "providers.*.models.*.limit": { d: "The model's token limits." },
  "**.limit.context": { d: "Tokens of context the model accepts in all.", e: "200000" },
  "**.limit.input": { d: "Tokens of input it accepts, when that is less than its context.", e: "180000" },
  "**.limit.output": { d: "Tokens it can produce in one response.", e: "32000" },

  experimental: { d: "Features still in development. They may change, break or be removed in any release." },
  "experimental.portable_shell_scanner": { d: "No longer has any effect: the built-in shell permission scanner is always on.", dep: true },
  "experimental.codemode_vm": { t: "Code Mode VM", d: "No longer has any effect: Code Mode always runs on the VM.", dep: true },
  "experimental.all_flags": { d: "Turn on every experimental flag except those that must be chosen one by one, like OPENCODE_FLAGS=all. A flag's own setting takes precedence; off leaves each build's defaults." },
  "experimental.todo": { t: "Todos", d: "Give agents a todowrite tool for tracking multi-step work. Off by default in every build." },
  "experimental.media_blob": { d: `Store new session media once, in a shared table, instead of in every message that uses it. ${OFF_IN_RELEASES}` },
  "experimental.artifacts": { d: `Experimental artifacts, kept by pluggable providers. ${OFF_IN_RELEASES}` },
  "experimental.console_watches": { d: `Watch Slack threads, GitHub pull requests, issues, commits and Actions runs, and the workspace's MCP servers' events through OpenCode Console, and wake sessions when they change. ${OFF_IN_RELEASES}` },
  "experimental.model_speeds": { d: `Offer a model's faster and slower service tiers as speeds of one model in the model picker, instead of separate entries. ${OFF_IN_RELEASES}` },
  "experimental.full_codemode": { d: `The whole of Code Mode that is still in progress. ${OFF_IN_RELEASES}` },
  "experimental.codemode_agents": { d: `Let Code Mode scripts start subagents with agent() and make single model calls with llm(), so one script can share out work, check it and combine the results. ${OFF_IN_RELEASES}` },
  "experimental.machines": { d: `Let a tool path name a machine, as in gpu:/work/train.py, and act on that machine's files and processes. ${OFF_IN_RELEASES}` },
  "experimental.home_memory": { d: `Give sessions a shared memory/, docs/ and scripts/ workspace, tidied by a daily session that reads recent conversations across projects. ${OFF_IN_RELEASES}` },
  "experimental.project_overlay": { d: `Load a personal settings folder for each project from ~/.config/opencode/project/<project-id>/, read like an extra .opencode folder that ranks above the project's own. ${OFF_IN_RELEASES}` },
  "experimental.opencode_api": { t: "OpenCode API", d: 'Let Code Mode scripts call the OpenCode HTTP API with fetch("opencode:///api/..."), already signed in. Only available in local and dev builds.' },
  "experimental.mcp_skills": { t: "MCP skills", d: `Load skills from MCP servers that offer them, named <server>:<skill>. ${OFF_IN_RELEASES}` },
  "experimental.compaction_jobs": { d: `List a session's subagents and running background jobs in its compaction checkpoints, so the agent can still continue them after compacting. ${OFF_IN_RELEASES}` },
  "experimental.sqlite_fts": { t: "Session search", d: `Build a full-text index of session titles and messages in the background, and give agents tools to search and read past sessions. The index stays once built. ${OFF_IN_RELEASES}` },
  "experimental.google_ai_plan": { t: "Google AI plan", d: "Offer Sign in with Google (AI Ultra), which runs Gemini models on your Google AI plan instead of an API key. Only available in local and dev builds." },
  "experimental.browser_stream_tunnel": { d: `Stream a remote desktop browser's traffic over one WebSocket per attached browser. ${OFF_IN_RELEASES}` },
  "experimental.video_generate": { t: "Video generation", d: "Settings for the generate_video tool, offered while a connected provider has a video model." },
  "experimental.video_generate.model": { d: "The generate_video tool's model when the agent does not choose one, as provider/model. Another is chosen when it is not available.", e: "openai/sora-3" },
  "experimental.part_rows": { d: "Save each part of a reply as it arrives instead of rewriting the whole message. On by default." },
  "experimental.image_generate": { t: "Image generation", d: "Settings for the generate_image tool, offered while a connected provider has an image model." },
  "experimental.image_generate.model": { d: "The generate_image tool's model when the agent does not choose one, as provider/model. Another is chosen when it is not available.", e: "openai/gpt-image-2" },
  "experimental.subagent_depth": { d: "How deeply subagents can start subagents of their own. Defaults to 1: a subagent cannot start another.", e: "2" },
  "experimental.location_idle_timeout": { d: "How long a project can go without session activity before its services are unloaded, such as 2 hours, or off to never unload. Defaults to 60 minutes. Running sessions and background jobs keep it loaded.", e: "2 hours" },
  "experimental.policies": { d: "The old place for policies: use the top-level Policies setting.", dep: true },
}

/**
 * The documentation page for each part of the configuration, most specific first. A path with no rule has no link:
 * opencode.ai/docs does not cover it.
 */
const DOCS: readonly (readonly [string, string])[] = [
  ["experimental.todo", "config/#todos"],
  ["experimental.subagent_depth", "config/#subagent-depth"],
  ["experimental.image_generate", "config/#image-generation"],
  ["experimental.location_idle_timeout", "config/#location-idle-timeout"],
  ["experimental.policies", "config/#deprecated-policies"],
  ["experimental", "config/#experimental"],
  ["agents.*.permissions", "permissions/"],
  ["agents.*.model", "agents/#model"],
  ["agents.*.request", "agents/#request"],
  ["agents.*.system", "agents/#system"],
  ["agents.*.description", "agents/#description"],
  ["agents.*.mode", "agents/#mode"],
  ["agents.*.hidden", "agents/#hidden"],
  ["agents.*.color", "agents/#color"],
  ["agents.*.steps", "agents/#steps"],
  ["agents.*.disabled", "agents/#disabled"],
  ["agents", "agents/"],
  ["mcp.timeout", "mcp-servers/#timeouts"],
  ["mcp.servers.*.timeout", "mcp-servers/#timeouts"],
  ["mcp.servers.*.oauth", "mcp-servers/#oauth"],
  ["mcp.servers.*.protocol", "mcp-servers/#protocol-version"],
  ["mcp.servers.*.pool", "mcp-servers/#shared-connections"],
  ["mcp.servers.*.url", "mcp-servers/#remote"],
  ["mcp.servers.*.headers", "mcp-servers/#remote"],
  ["mcp.servers.*.command", "mcp-servers/#local"],
  ["mcp.servers.*.cwd", "mcp-servers/#local"],
  ["mcp.servers.*.environment", "mcp-servers/#local"],
  ["mcp", "mcp-servers/"],
  ["providers.*.models.*.settings.cache", "models/#cache-lifetime"],
  ["providers.*.settings.cache", "models/#cache-lifetime"],
  ["providers.*.models.*.settings.compaction", "compaction/"],
  ["providers.*.settings.compaction", "compaction/"],
  ["providers.*.models.*.variants", "models/#variants"],
  ["providers.*.models.*.capabilities.reasoning", "models/#reasoning"],
  ["providers.*.models.*.compatibility", "models/#compatibility"],
  ["providers.*.models.*.limit", "providers/#context-limits"],
  ["providers.*.models", "models/"],
  ["providers.*.settings.timeout", "providers/#timeouts"],
  ["providers.*.settings.headerTimeout", "providers/#timeouts"],
  ["providers.*.settings.chunkTimeout", "providers/#timeouts"],
  ["providers.*.settings.encoding", "providers/#request-encoding"],
  ["providers.*.settings.transport", "providers/#websockets"],
  ["providers.*.package", "providers/#packages"],
  ["providers.*.headers", "providers/#requests"],
  ["providers.*.body", "providers/#requests"],
  ["providers", "providers/"],
  ["commands.*.template", "commands/#arguments"],
  ["commands", "commands/"],
  ["$schema", "config/#schema"],
  ["shell", "config/#shell"],
  ["model", "models/"],
  ["default_agent", "config/#agent"],
  ["update", "config/#updates"],
  ["enterprise", "enterprise/"],
  ["username", "config/#username"],
  ["permissions", "permissions/"],
  ["policies", "policies/"],
  ["snapshots", "snapshots/"],
  ["watcher", "config/#watcher"],
  ["formatter", "formatters/"],
  ["media", "attachments/"],
  ["tool_output", "config/#output"],
  ["compaction", "compaction/"],
  ["skills", "skills/"],
  ["instructions", "instructions/"],
  ["references", "references/"],
  ["websearch", "websearch/"],
  ["plugins", "plugins/"],
  ["worktree", "config/#worktrees"],
  ["warming", "warming/"],
]

const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((part, index) => part === b[index])

/** The note for a setting path (`*` for a collection entry, no list positions); undefined when there is none. */
export function noteFor(path: readonly string[]): Note | undefined {
  const exact = NOTES[path.join(".")]
  if (exact) return exact
  let best: { note: Note; length: number } | undefined
  for (const [pattern, note] of Object.entries(NOTES)) {
    if (!pattern.startsWith("**.")) continue
    const tail = pattern.slice(3).split(".")
    if (tail.length <= path.length && same(path.slice(path.length - tail.length), tail) && (!best || tail.length > best.length)) best = { note, length: tail.length }
  }
  return best?.note
}

/** The opencode.ai documentation page for a setting path, or undefined when the documentation does not cover it. */
export function docsFor(path: readonly string[]): string | undefined {
  for (const [prefix, page] of DOCS) {
    const parts = prefix.split(".")
    // `*` stands for any entry name, so a real name (`agents.build.steps`) matches as well as the pattern does.
    if (parts.length <= path.length && parts.every((part, index) => part === "*" || part === path[index])) return `${DOCS_ROOT}${page}`
  }
  return undefined
}

const plain = (text: string) => {
  const bare = text.replace(/`([^`]*)`/g, "$1").replace(/\s+/g, " ").trim()
  return /[.!?)]$/.test(bare) ? bare : `${bare}.`
}

const isObject = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === "object" && !Array.isArray(value)

/** Short words a title keeps in lower case unless they start or end it. */
const MINOR = new Set(["a", "an", "and", "as", "at", "but", "by", "for", "from", "if", "in", "into", "nor", "of", "on", "or", "per", "the", "to", "via", "vs", "with"])

/**
 * A setting's name in title case: "Time zone" reads "Time Zone", "Prune notification type" "Prune Notification Type".
 * Short joining words stay lower case ("Files the Server Reads"); a word that already has a capital after its first
 * letter (MCP, OAuth, OpenCode, IDs) and anything starting with a symbol or digit is kept as written. Each part of a
 * hyphenated word is treated alike ("Full-Text", "Built-in").
 */
export function titleCase(text: string): string {
  const words = text.split(" ")
  return words
    .map((word, index) =>
      word
        .split("-")
        .map((part, at, parts) => {
          const edge = (index === 0 && at === 0) || (index === words.length - 1 && at === parts.length - 1)
          if (!/^[a-z]/i.test(part) || /[A-Z]/.test(part.slice(1))) return part
          if (!edge && MINOR.has(part.toLowerCase())) return part.toLowerCase()
          return part.charAt(0).toUpperCase() + part.slice(1)
        })
        .join("-"),
    )
    .join(" ")
}

/**
 * The schema with a readable name, description, example, enum labels and documentation link on every setting this
 * table knows (`x-cfg-labels`, `x-cfg-docs`, `x-cfg-key`). What the server's schema already states is kept.
 */
export function annotate(root: JsonSchema): JsonSchema {
  return walk(root, [], false)
}

function walk(node: JsonSchema, path: readonly string[], setting: boolean): JsonSchema {
  const out: Record<string, unknown> = { ...node }
  if (isObject(node.properties)) out.properties = Object.fromEntries(Object.entries(node.properties).map(([key, child]) => [key, walk(child as JsonSchema, [...path, key], true)]))
  if (isObject(node.additionalProperties)) out.additionalProperties = walk(node.additionalProperties as JsonSchema, [...path, "*"], false)
  if (isObject(node.items)) out.items = walk(node.items as JsonSchema, path, false)
  for (const key of ["anyOf", "oneOf"] as const) {
    const list = node[key]
    if (Array.isArray(list)) out[key] = list.map((item) => (isObject(item) ? walk(item as JsonSchema, path, false) : item))
  }
  if (!setting) return out as JsonSchema
  const note = noteFor(path)
  const docs = docsFor(path)
  // The server's text is shown as plain sentences: its Markdown code marks would show as backticks.
  if (node.description) out.description = plain(node.description)
  const title = typeof node.title === "string" && node.title ? node.title : note?.t
  if (title) out.title = titleCase(title)
  if (note) {
    if (!node.description) out.description = note.d
    if (note.e !== undefined && !Array.isArray(node.examples)) out.examples = [note.e]
    if (note.k) out["x-cfg-key"] = note.k
    if (note.labels) out["x-cfg-labels"] = note.labels
    if (note.dep) out.deprecated = true
  }
  if (docs) out["x-cfg-docs"] = docs
  return out as JsonSchema
}

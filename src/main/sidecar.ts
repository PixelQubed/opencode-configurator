/**
 * The Desktop app's own OpenCode server, called with the credentials the app reports (`ctx.serverEndpoints`):
 *
 * - `GET /openapi.json`         the server's API description; it carries the configuration schema it decodes with
 * - `GET /api/info`             the server's version, which keys the cached schema
 * - `GET /api/config`           `?location[directory]=` the documents it read for a location, in order, as decoded
 * - `GET /api/model`            the models available at a location (providers configured and connected)
 * - `GET /api/agent`            the agents at a location, each with its whole permission list
 * - `GET /api/config/shell`     the shells it can run
 * - `GET /api/project`          the projects it knows
 * - `GET /api/mcp`              MCP servers at a location and their connection status
 * - `POST /api/experimental/mcp/{name}/connect` and `/disconnect`
 *                                connect or disconnect a configured MCP server (the server's runtime only; nothing
 *                                is written to configuration)
 * - `GET /api/event`            its event stream, followed for event types only
 *
 * Adapted from OpenCode Extension Manager (src/main/runtime.ts, MIT). Apart from the MCP actions, nothing here
 * changes the server's state.
 */
export interface Endpoint {
  readonly url: string
  readonly headers: Readonly<Record<string, string>>
}

export class ServerError extends Error {}

export const locationQuery = (directory?: string) => (directory ? `?location[directory]=${encodeURIComponent(directory)}` : "")

export class Sidecar {
  constructor(private readonly endpoint: () => Endpoint | undefined) {}

  private async call(path: string, timeoutMs = 15_000, method: "GET" | "POST" = "GET"): Promise<unknown> {
    const endpoint = this.endpoint()
    if (!endpoint) throw new ServerError("The Desktop app's server is not running yet.")
    let response: Response
    try {
      response = await fetch(`${endpoint.url.replace(/\/+$/, "")}${path}`, { method, headers: { ...endpoint.headers, accept: "application/json" }, signal: AbortSignal.timeout(timeoutMs) })
    } catch (error) {
      throw new ServerError(`The OpenCode server did not answer (${error instanceof Error ? error.message : String(error)}).`)
    }
    const text = await response.text()
    if (!response.ok) {
      // Say what the server said when it says it plainly (`{ "message": … }` or `{ "data": { "message": … } }`).
      let said = ""
      try {
        const body = JSON.parse(text) as { message?: unknown; data?: { message?: unknown } }
        const found = body.message ?? body.data?.message
        if (typeof found === "string") said = `: ${found.slice(0, 300)}`
      } catch {
        // Not JSON.
      }
      throw new ServerError(`The OpenCode server answered HTTP ${response.status} for ${path.split("?")[0]}${said}.`)
    }
    return text ? (JSON.parse(text) as unknown) : undefined
  }

  private async data(path: string): Promise<unknown> {
    const parsed = await this.call(path)
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) && "data" in parsed ? (parsed as { data: unknown }).data : parsed
  }

  openapi = () => this.call("/openapi.json", 30_000)
  /** The server's own version, as `GET /api/info` reports it. */
  version = async () => String(((await this.call("/api/info")) as { version?: unknown } | undefined)?.version ?? "")
  config = (directory?: string) => this.data(`/api/config${locationQuery(directory)}`)
  models = (directory?: string) => this.data(`/api/model${locationQuery(directory)}`)
  agents = (directory?: string) => this.data(`/api/agent${locationQuery(directory)}`)
  shells = () => this.data("/api/config/shell")
  mcp = (directory?: string) => this.data(`/api/mcp${locationQuery(directory)}`)
  /** Connects (or disconnects) a configured MCP server; resolves when the server has finished trying. */
  mcpAction = async (name: string, action: "connect" | "disconnect", directory?: string) => {
    await this.call(`/api/experimental/mcp/${encodeURIComponent(name)}/${action}${locationQuery(directory)}`, 60_000, "POST")
  }

  async projects(): Promise<{ id: string; directory: string }[]> {
    const data = await this.data("/api/project")
    if (!Array.isArray(data)) return []
    return data
      .map((item) => item as { id?: unknown; canonical?: unknown; worktree?: unknown })
      .map((item) => ({ id: typeof item.id === "string" ? item.id : "", directory: typeof item.canonical === "string" ? item.canonical : typeof item.worktree === "string" ? item.worktree : "" }))
      .filter((item) => item.directory !== "")
  }

  /** Follows the event stream until `signal` aborts, passing on each event's type only; reconnects with back-off. */
  async follow(onEvent: (type: string) => void, signal: AbortSignal): Promise<void> {
    let delay = 1_000
    while (!signal.aborted) {
      const endpoint = this.endpoint()
      try {
        if (!endpoint) throw new ServerError("no endpoint yet")
        const response = await fetch(`${endpoint.url.replace(/\/+$/, "")}/api/event`, { headers: { ...endpoint.headers, accept: "text/event-stream" }, signal })
        if (!response.ok || !response.body) throw new ServerError(`HTTP ${response.status}`)
        delay = 1_000
        onEvent("stream.connected")
        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ""
        for (;;) {
          const { value, done } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true })
          let end: number
          while ((end = buffer.search(/\r?\n\r?\n/)) >= 0) {
            const block = buffer.slice(0, end)
            buffer = buffer.slice(end).replace(/^\r?\n\r?\n/, "")
            const data = block.split(/\r?\n/).filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trim()).join("\n")
            if (!data) continue
            try {
              const type = (JSON.parse(data) as { type?: unknown }).type
              if (typeof type === "string") onEvent(type)
            } catch {
              // Not JSON: nothing to pass on.
            }
          }
        }
      } catch {
        if (signal.aborted) return
      }
      await new Promise((resolve) => setTimeout(resolve, delay))
      delay = Math.min(delay * 2, 30_000)
    }
  }
}

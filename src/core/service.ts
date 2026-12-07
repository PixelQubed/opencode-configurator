/**
 * The background server's own settings: `service.json` in the global configuration folder. The OpenAPI document does
 * not describe this file, so its shape is stated here as the 2.4.5 server decodes it (`ServiceConfig`, the keys
 * `opencode service set` accepts: disabled, remote, hostname, port, password, cors, env). The server reads it when
 * it starts, so a change applies after `opencode service restart`.
 */
import type { JsonSchema } from "../shared/core/options"

export const SERVICE_FILE = "service.json"

export const SERVICE_SCHEMA: JsonSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    hostname: { type: "string", title: "Host Name", description: "The address the background server listens on. Loopback (127.0.0.1) keeps it on this machine." },
    port: { type: "integer", title: "Port", minimum: 1, maximum: 65535, description: "The port the background server listens on." },
    password: { type: "string", title: "Password", writeOnly: true, description: "The password clients must send. Without one the server makes its own when it starts." },
    cors: { type: "array", title: "Allowed CORS Origins", items: { type: "string" }, description: "Extra browser origins allowed to call the server." },
    env: { type: "object", title: "Environment Variables", additionalProperties: { type: "string", writeOnly: true }, description: "Variables the background server starts with. Values are treated as credentials." },
    disabled: { type: "boolean", title: "Disabled", description: "Stops clients from starting the background server." },
    remote: { type: "object", title: "Remote Route", additionalProperties: false, properties: { route: { type: "string" } }, required: ["route"], description: "Reach this server through a remote route." },
  },
}

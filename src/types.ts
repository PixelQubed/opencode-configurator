/**
 * The values the main process sends the window. Everything is plain JSON; credentials are masked before they leave
 * the main process (see src/shared/core/options.ts `mask`).
 */
import type { JsonObject, JsonSchema, Json } from "./shared/core/options"
import type { AvailableModel } from "./core/models"
import type { PermissionRule } from "./core/permissions"

/**
 * Where a configuration document comes from, in the server's reading order (lowest precedence first):
 * integration and managed-policy documents, the global folder, `$OPENCODE_CONFIG`, project files, project
 * `.opencode` folders, `$OPENCODE_CONFIG_CONTENT`, managed system files.
 */
export type LayerKind = "integration" | "global" | "explicit" | "project" | "project-dir" | "environment" | "managed"

export interface LayerView {
  /** The file's path, or `env:OPENCODE_CONFIG_CONTENT` for the variable. */
  readonly id: string
  readonly kind: LayerKind
  readonly path: string
  /** The server listed this document for the location (it read and accepted it). */
  readonly read: boolean
  readonly exists: boolean
  /** The configurator may write it: a global, `$OPENCODE_CONFIG` or project file. Managed and variable layers are read-only. */
  readonly editable: boolean
  /** The values as the server decoded them: invalid and unknown settings are already dropped. Masked. */
  readonly server?: JsonObject
  /** The values as written in the file. Masked. */
  readonly file?: JsonObject
  /** How many values are masked in `file`. */
  readonly secrets: number
  readonly parseError: string
  /** SHA-256 of the file's text as read, for refusing a save when it changed meanwhile; "" when there is none. */
  readonly hash: string
}

export interface AgentView {
  readonly id: string
  readonly name: string
  readonly mode: string
  readonly hidden: boolean
  readonly description: string
  readonly model?: { readonly providerID: string; readonly id: string; readonly variant?: string }
  /** The agent's whole rule list as the server evaluates it, built-in rules included. */
  readonly permissions: readonly PermissionRule[]
}

/** An MCP server as the server reports it for a location (`GET /api/mcp`). */
export interface McpView {
  readonly name: string
  readonly status: "connected" | "pending" | "disabled" | "failed" | "needs_auth" | "unknown"
  /** Why it failed or needs authorisation. */
  readonly error?: string
}

export interface McpActionResult {
  readonly ok: boolean
  readonly error: string
  /** The server's status for it after the action, when it lists it. */
  readonly server?: McpView
}

export interface ShellView {
  readonly name: string
  readonly path: string
  readonly acceptable: boolean
}

export interface ServiceView {
  readonly path: string
  readonly exists: boolean
  readonly value?: JsonObject
  readonly secrets: number
  readonly parseError: string
  readonly hash: string
}

export type Severity = "error" | "warning" | "info"

/** One read-only finding. `code` selects the message; `params` fill it in. */
export interface Diagnostic {
  readonly severity: Severity
  readonly code: string
  /** The layer (file path or variable id) it concerns. */
  readonly layer?: string
  /** A JSON pointer inside that layer. */
  readonly path?: string
  readonly params?: Readonly<Record<string, string | number>>
}

export interface Snapshot {
  readonly at: number
  readonly server: { readonly ok: boolean; readonly version: string; readonly error: string }
  readonly schema?: { readonly root: JsonSchema; readonly version: string; readonly unresolved: readonly string[] }
  /** The project directory the layers were read for, or "" for the global view. */
  readonly location: string
  readonly globalDir: string
  readonly layers: readonly LayerView[]
  readonly models: readonly AvailableModel[]
  readonly agents: readonly AgentView[]
  readonly shells: readonly ShellView[]
  /** MCP servers and their connection status; empty when the server could not say. */
  readonly mcp: readonly McpView[]
  readonly projects: readonly { readonly id: string; readonly directory: string }[]
  readonly service: ServiceView
  readonly diagnostics: readonly Diagnostic[]
}

export interface DiffLine {
  readonly kind: "same" | "add" | "remove" | "gap"
  readonly text: string
}

/** When a saved change is expected to take effect. */
export type Applies = "live" | "service-restart" | "desktop-relaunch"

export interface ApplyNote {
  readonly applies: Applies
  /** The top-level settings this note covers. */
  readonly keys: readonly string[]
}

export interface Preview {
  readonly ok: boolean
  /** Why the change cannot be saved; "" when it can. */
  readonly error: string
  readonly diff: readonly DiffLine[]
  readonly changes: number
  readonly applies: readonly ApplyNote[]
}

export interface HistoryChange {
  readonly path: readonly string[]
  /** Undefined when the setting was not present; never present for a credential. */
  readonly before?: Json
  readonly after?: Json
  /** A credential changed: its values are not kept, so this part cannot be rolled back. */
  readonly secret?: boolean
}

export interface HistoryEntry {
  readonly id: string
  readonly at: number
  readonly file: string
  /** `save` or `rollback` (of another entry). */
  readonly kind: "save" | "rollback"
  readonly of?: string
  readonly changes: readonly HistoryChange[]
}

export interface SaveResult {
  readonly ok: boolean
  readonly error: string
  readonly applies: readonly ApplyNote[]
  readonly entry?: HistoryEntry
  /** Parts a rollback could not restore (credentials). */
  readonly skipped?: readonly string[]
}

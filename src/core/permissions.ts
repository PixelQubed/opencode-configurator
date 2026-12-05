/**
 * Permission rules as OpenCode 2.4.5 evaluates them (read from the server bundle; see docs/precedence.md):
 *
 * - A rule is `{ action, resource, effect }`; `effect` is `allow`, `ask` or `deny`.
 * - `action` and `resource` are patterns: `*` matches any text, `?` one character, and a pattern ending in ` *`
 *   also matches the text without the trailing argument (`git *` matches `git`). Backslashes count as `/`.
 * - Rules are kept in one ordered list: the agent's built-in rules, then every document's top-level `permissions`
 *   in document order, then the agent's own `permissions`, then the agent's built-in restrictions.
 * - The **last** rule that matches decides. With no match the answer is `ask`.
 *
 * Path actions (`read`, `edit`, `external_directory`) may compare case-insensitively depending on the path's
 * volume; this module matches every action case-insensitively, which is the server's default, and says so.
 */
export type Effect = "allow" | "ask" | "deny"

export interface PermissionRule {
  readonly action: string
  readonly resource: string
  readonly effect: Effect
}

export const EFFECTS: readonly Effect[] = ["allow", "ask", "deny"]

/** Actions the 2.4.5 server asks permission for, offered as suggestions; any other text is still accepted. */
export const KNOWN_ACTIONS = [
  "*", "read", "edit", "write", "shell", "glob", "grep", "external_directory", "webfetch", "websearch", "question",
  "skill", "subagent", "browser", "mcp", "provider.use",
] as const

/** Whether `text` matches `pattern`, as the server's matcher does. */
export function matches(text: string, pattern: string, ignoreCase = true): boolean {
  const subject = text.replaceAll("\\", "/")
  let source = pattern.replaceAll("\\", "/").replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".")
  if (source.endsWith(" .*")) source = source.slice(0, -3) + "( .*)?"
  return new RegExp(`^${source}$`, ignoreCase ? "si" : "s").test(subject)
}

export interface Decision {
  readonly effect: Effect
  /** The index of the rule that decided, or -1 when none matched and the answer is `ask`. */
  readonly index: number
}

/** The last matching rule decides; nothing matching means `ask`. */
export function evaluate(rules: readonly PermissionRule[], action: string, resource: string): Decision {
  for (let index = rules.length - 1; index >= 0; index--) {
    const rule = rules[index]!
    if (matches(action, rule.action) && matches(resource, rule.resource)) return { effect: rule.effect, index }
  }
  return { effect: "ask", index: -1 }
}

/**
 * Whether every action and resource `inner` matches is also matched by `outer`, judged on the patterns' text: true
 * when `outer` is `*`, equal to `inner`, or matches `inner` read literally and `inner` has no wildcards.
 */
export function covers(outer: string, inner: string): boolean {
  if (outer === "*" || outer === inner) return true
  if (/[*?]/.test(inner)) return false
  return matches(inner, outer)
}

export interface Finding {
  /** The rule that can never decide. */
  readonly index: number
  /** The later rule that always decides first. */
  readonly by: number
  /** `redundant` when both give the same effect; `overridden` when the later one gives another. */
  readonly kind: "redundant" | "overridden"
}

/** Rules that can never decide, because a later rule matches everything they match. */
export function shadowed(rules: readonly PermissionRule[]): Finding[] {
  const out: Finding[] = []
  rules.forEach((rule, index) => {
    for (let later = rules.length - 1; later > index; later--) {
      const other = rules[later]!
      if (covers(other.action, rule.action) && covers(other.resource, rule.resource)) {
        out.push({ index, by: later, kind: other.effect === rule.effect ? "redundant" : "overridden" })
        return
      }
    }
  })
  return out
}

export function isRule(value: unknown): value is PermissionRule {
  const rule = value as PermissionRule
  return Boolean(rule) && typeof rule === "object" && typeof rule.action === "string" && typeof rule.resource === "string" && EFFECTS.includes(rule.effect)
}

/** The rules of a `permissions` value; anything that is not a well-formed rule is left out. */
export const rulesOf = (value: unknown): PermissionRule[] => (Array.isArray(value) ? value.filter(isRule) : [])

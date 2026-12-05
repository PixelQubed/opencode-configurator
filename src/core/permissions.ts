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

/** One rule of an agent's list, with where it comes from. */
export interface PlacedRule {
  readonly rule: PermissionRule
  /** `server`: built in or from a file not being edited; `saved` / `draft`: the edited file's rule as saved or as edited. */
  readonly origin: "server" | "saved" | "draft"
  /** For the edited file's rules: the rule's position in that file's list. */
  readonly position?: number
}

const sameRule = (a: PermissionRule, b: PermissionRule) => a.action === b.action && a.resource === b.resource && a.effect === b.effect

function find(list: readonly PermissionRule[], block: readonly PermissionRule[], from: number): number {
  if (block.length === 0) return -1
  for (let start = from; start + block.length <= list.length; start++) if (block.every((rule, offset) => sameRule(rule, list[start + offset]!))) return start
  return -1
}

/**
 * An agent's whole rule list as the server reports it, with one file's saved rules replaced by its draft: the
 * file's top-level `permissions` and its `agents.<agent>.permissions`. The server's list is built-in rules, then
 * every document's top-level rules in reading order (`top`), then every document's rules for this agent (`own`),
 * then built-in restrictions; the edited file's rules are found at their place inside those blocks. Returns
 * undefined when that place cannot be found (no saved rules to anchor on, or a list that does not match).
 */
export function withDraft(input: {
  readonly list: readonly PermissionRule[]
  /** Per document the server read, in reading order: its top-level and its agent rules as saved. */
  readonly top: readonly (readonly PermissionRule[])[]
  readonly own: readonly (readonly PermissionRule[])[]
  /** The edited document's index in `top` and `own`. */
  readonly at: number
  readonly draftTop: readonly PermissionRule[]
  readonly draftOwn: readonly PermissionRule[]
}): PlacedRule[] | undefined {
  const { list, top, own, at } = input
  const allTop = top.flat()
  const allOwn = own.flat()
  const topStart = find(list, allTop, 0)
  const ownStart = find(list, allOwn, topStart < 0 ? 0 : topStart + allTop.length)
  if (allTop.length > 0 && topStart < 0) return undefined
  if (allOwn.length > 0 && ownStart < 0) return undefined
  // Anchor each block on itself, or on the other block it sits next to.
  const topAt = topStart >= 0 ? topStart : ownStart >= 0 ? ownStart : -1
  const ownAt = ownStart >= 0 ? ownStart : topStart >= 0 ? topStart + allTop.length : -1
  if (topAt < 0 || ownAt < 0) return undefined
  const before = (blocks: readonly (readonly PermissionRule[])[]) => blocks.slice(0, at).reduce((sum, block) => sum + block.length, 0)
  const server = (from: number, to: number) => list.slice(from, to).map((rule): PlacedRule => ({ rule, origin: "server" }))
  // A rule the saved file already has (each saved rule matched once) is shown as saved even when others changed.
  const mine = (draft: readonly PermissionRule[], saved: readonly PermissionRule[]) => {
    const unmatched = [...saved]
    return draft.map((rule, position): PlacedRule => {
      const found = unmatched.findIndex((other) => sameRule(other, rule))
      if (found >= 0) unmatched.splice(found, 1)
      return { rule, origin: found >= 0 ? "saved" : "draft", position }
    })
  }
  const topMine = topAt + before(top)
  const ownMine = ownAt + before(own)
  const savedTop = top[at] ?? []
  const savedOwn = own[at] ?? []
  return [
    ...server(0, topMine),
    ...mine(input.draftTop, savedTop),
    ...server(topMine + savedTop.length, ownMine),
    ...mine(input.draftOwn, savedOwn),
    ...server(ownMine + savedOwn.length, list.length),
  ]
}

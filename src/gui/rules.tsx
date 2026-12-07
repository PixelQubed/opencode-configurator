/**
 * Ordered permission rules. The server checks a list in order and the last matching rule decides; every file's
 * top-level rules are joined in reading order, and each agent adds its own after them. The editor keeps the order,
 * marks rules a later rule always beats (in this file or a later one), and keeps items it cannot show as rules.
 * The tester evaluates an agent's whole list as the server reports it.
 */
import { For, Index, Show, createMemo, createSignal, createUniqueId } from "solid-js"
import type { Context } from "@opencode/plugin/gui"
import { EFFECTS, KNOWN_ACTIONS, type PermissionRule, evaluate, isRule, shadowed } from "../core/permissions"
import type { Json, JsonSchema } from "../shared/core/options"
import { humanise, layerName, layerValues, optionLabel } from "./format"
import { Select } from "./select"
import type { FormEnv } from "./form"
import { JsonField } from "./form"

type T = (key: string, params?: Record<string, unknown>) => string

/** A list of `{action, resource, effect}` objects. */
export function isRulesSchema(schema: JsonSchema): boolean {
  const item = schema.items?.properties
  return schema.type === "array" && Boolean(item?.action && item?.resource && item?.effect)
}

const valueAt = (value: Json | undefined, path: readonly string[]): Json | undefined => {
  let current = value
  for (const key of path) {
    if (!current || typeof current !== "object" || Array.isArray(current)) return undefined
    current = (current as Record<string, Json>)[key]
  }
  return current
}

export function RulesEditor(props: { env: FormEnv; path: readonly string[]; schema: JsonSchema; value: readonly Json[]; set: (value: Json[]) => void }) {
  const ui = props.env.ctx.ui
  const t = props.env.ctx.t as T
  const item = () => props.schema.items!
  const actions = () => item().properties?.action?.enum as readonly string[] | undefined
  const effects = () => (item().properties?.effect?.enum as readonly string[] | undefined) ?? EFFECTS
  const listId = createUniqueId()
  const update = (index: number, next: Json | undefined) => {
    const copy = [...props.value]
    if (next === undefined) copy.splice(index, 1)
    else copy[index] = next
    props.set(copy)
  }
  const move = (index: number, by: number) => {
    const copy = [...props.value]
    const [moved] = copy.splice(index, 1)
    copy.splice(index + by, 0, moved!)
    props.set(copy)
  }
  const setPart = (index: number, key: "action" | "resource" | "effect", value: string) => {
    const current = props.value[index]
    update(index, { ...(current && typeof current === "object" && !Array.isArray(current) ? current : {}), [key]: value })
  }
  /** Findings for this file's rules, against every file's list joined in reading order. */
  const findings = createMemo(() => {
    const out = new Map<number, string>()
    const context = props.env.rulesContext?.(props.path, props.value)
    if (!context) {
      const rules = props.value.map((rule, index) => ({ rule, index })).filter((entry) => isRule(entry.rule)) as unknown as { rule: PermissionRule; index: number }[]
      for (const finding of shadowed(rules.map((entry) => entry.rule))) {
        out.set(rules[finding.index]!.index, t(`rules.${finding.kind}`, { by: rules[finding.by]!.index + 1, where: t("rules.title") }))
      }
      return out
    }
    for (const finding of shadowed(context.list.map((entry) => entry.rule))) {
      const at = context.list[finding.index]!
      const by = context.list[finding.by]!
      if (at.mine) out.set(at.index, t(`rules.${finding.kind}`, { by: by.index + 1, where: by.where }))
    }
    return out
  })
  return (
    <div class="cfg-rules">
      {/* How the list is read is in the setting's description. Policies have no Ask: nothing is asked about. */}
      <Show when={props.value.length > 0}>
        <p class="cfg-effects" aria-label={t("rules.counts")}>
          <For each={["allow", "ask", "deny"] as const}>
            {(effect) => (
              <span class="cfg-tag" data-effect={effect}>
                {t(`effect.${effect}`)} {props.value.filter((rule) => isRule(rule) && (rule as unknown as PermissionRule).effect === effect).length}
              </span>
            )}
          </For>
        </p>
      </Show>
      <Show when={props.value.length > 0} fallback={<p class="cfg-muted">{effects().includes("ask") ? t("rules.empty") : t("rules.empty.policies")}</p>}>
        <div class="cfg-rules-head" aria-hidden="true">
          <span>#</span>
          <span>{t("rules.action")}</span>
          <span>{t("rules.resource")}</span>
          <span>{t("rules.effect")}</span>
          <span />
        </div>
      </Show>
      {/* By position: editing a rule keeps its row, so focus stays where it was. */}
      <Index each={props.value}>
        {(rule, index) => (
          <div class="cfg-rule" data-effect={isRule(rule()) ? (rule() as unknown as PermissionRule).effect : undefined} data-finding={findings().has(index) ? "" : undefined}>
            <span class="cfg-muted cfg-rule-index">{index + 1}</span>
            <Show
              when={isRule(rule()) ? (rule() as unknown as PermissionRule) : undefined}
              fallback={<JsonField ctx={props.env.ctx} label={`${t("rules.title")} ${index + 1}`} value={rule()} set={(next) => update(index, next)} rows={2} />}
            >
              {(valid) => (
                <>
                  <Show
                    when={actions()}
                    fallback={<input class="cfg-input cfg-mono" list={listId} value={valid().action} aria-label={`${t("rules.action")} ${index + 1}`} onChange={(event) => setPart(index, "action", event.currentTarget.value.trim())} />}
                  >
                    {(list) => <Select ui={ui} label={`${t("rules.action")} ${index + 1}`} value={valid().action} options={list().map((value) => ({ value, label: value === "*" ? t("rules.action.any") : humanise(value) }))} onChange={(next) => setPart(index, "action", next)} />}
                  </Show>
                  <input class="cfg-input cfg-mono" value={valid().resource} placeholder={t("rules.resource.example")} aria-label={`${t("rules.resource")} ${index + 1}`} onChange={(event) => setPart(index, "resource", event.currentTarget.value)} />
                  <Select ui={ui} label={`${t("rules.effect")} ${index + 1}`} value={valid().effect} options={effects().map((value) => ({ value, label: t(`effect.${value}`) }))} onChange={(next) => setPart(index, "effect", next)} />
                </>
              )}
            </Show>
            <div class="cfg-rule-actions">
              <ui.IconButton icon="arrow-up" size="small" variant="ghost" label={`${t("field.moveUp")} ${index + 1}`} disabled={index === 0} onClick={() => move(index, -1)} />
              <ui.IconButton icon="chevron-down" size="small" variant="ghost" label={`${t("field.moveDown")} ${index + 1}`} disabled={index === props.value.length - 1} onClick={() => move(index, 1)} />
              <ui.IconButton icon="trash" size="small" variant="ghost" label={t("field.removeItem", { name: t("rules.title"), index: index + 1 })} onClick={() => update(index, undefined)} />
            </div>
            <Show when={findings().get(index)}>
              {(note) => (
                <span class="cfg-issue cfg-rule-note" data-tone="warn">
                  {note()}
                </span>
              )}
            </Show>
          </div>
        )}
      </Index>
      <datalist id={listId}>
        <For each={KNOWN_ACTIONS}>{(action) => <option value={action} />}</For>
      </datalist>
      <div>
        <ui.Button size="small" variant="ghost" icon="plus-small" onClick={() => props.set([...props.value, { action: actions()?.[0] ?? "shell", resource: "*", effect: effects().includes("ask") ? "ask" : effects()[0]! }])}>
          {effects().includes("ask") ? t("rules.add") : t("rules.add.policies")}
        </ui.Button>
      </div>
    </div>
  )
}

export interface RuleSource {
  readonly rule: PermissionRule
  /** The rule's position in its own file's list. */
  readonly index: number
  /** The file's name. */
  readonly where: string
  /** The rule is in the file being edited. */
  readonly mine: boolean
}

/** Every layer's rules at `path` in reading order, with the draft of `file` in place of what is saved. */
export function ruleSources(env: FormEnv, file: string, draftDocument: Json, path: readonly string[], draftList?: readonly Json[]): RuleSource[] | undefined {
  const snapshot = env.snapshot()
  if (!snapshot || env.service) return undefined
  const t = env.ctx.t as T
  const { values, at } = layerValues(snapshot, file, (draftDocument ?? {}) as Record<string, Json>)
  return values.flatMap((value, layer) => {
    const list = layer === at && draftList ? draftList : valueAt(value, path)
    if (!Array.isArray(list)) return []
    return list.flatMap((rule, index) => (isRule(rule) ? [{ rule, index, where: layerName(t, snapshot.layers[layer]!), mine: layer === at }] : []))
  })
}

/** The top-level rules of every file, joined in the order the server reads them. */
export function EffectiveRules(props: { ctx: Context; sources: readonly RuleSource[] }) {
  const t = props.ctx.t as T
  const findings = createMemo(() => new Map(shadowed(props.sources.map((item) => item.rule)).map((finding) => [finding.index, finding])))
  return (
    <Show when={props.sources.length > 0} fallback={<p class="cfg-muted">{t("rules.effective.none")}</p>}>
      <ol class="cfg-effective">
        <For each={props.sources}>
          {(source, index) => (
            <li data-mine={source.mine ? "" : undefined} data-finding={findings().has(index()) ? findings().get(index())!.kind : undefined}>
              <span class="cfg-tag" data-tone={source.rule.effect === "allow" ? "success" : source.rule.effect === "deny" ? "danger" : "warn"}>{t(`effect.${source.rule.effect}`)}</span>
              <span class="cfg-mono">{source.rule.action}</span>
              <span class="cfg-mono cfg-grow">{source.rule.resource}</span>
              <span class="cfg-muted">{source.where} #{source.index + 1}</span>
            </li>
          )}
        </For>
      </ol>
    </Show>
  )
}

/** Which rule decides a request, for an agent's whole list as the server reports it. */
export function RuleTester(props: { ctx: Context; agents: readonly { id: string; name: string; permissions: readonly PermissionRule[] }[] }) {
  const ui = props.ctx.ui
  const t = props.ctx.t as T
  const [agent, setAgent] = createSignal("")
  const [action, setAction] = createSignal("shell")
  const [resource, setResource] = createSignal("")
  const listId = createUniqueId()
  const chosen = () => props.agents.find((item) => item.id === agent()) ?? props.agents[0]
  const decision = () => (chosen() ? evaluate(chosen()!.permissions, action(), resource()) : undefined)
  return (
    <div class="cfg-tester">
      <p class="cfg-help">{t("rules.tester.intro")}</p>
      <div class="cfg-tester-row">
        <Select ui={ui} label={t("rules.tester.agent")} value={chosen()?.id} options={props.agents.map((item) => ({ value: item.id, label: optionLabel(item.name) }))} onChange={setAgent} />
        <input class="cfg-input cfg-mono" list={listId} value={action()} aria-label={t("rules.action")} placeholder={t("rules.action")} onInput={(event) => setAction(event.currentTarget.value)} />
        <input class="cfg-input cfg-mono" value={resource()} aria-label={t("rules.resource")} placeholder="git status" onInput={(event) => setResource(event.currentTarget.value)} />
        <datalist id={listId}>
          <For each={KNOWN_ACTIONS}>{(item) => <option value={item} />}</For>
        </datalist>
      </div>
      <Show when={decision()}>
        {(found) => (
          <p class="cfg-decision" data-effect={found().effect} role="status">
            {found().index < 0
              ? t("rules.tester.none")
              : t("rules.tester.result", {
                  effect: t(`effect.${found().effect}`),
                  index: found().index + 1,
                  rule: `${chosen()!.permissions[found().index]!.action} ${chosen()!.permissions[found().index]!.resource}`,
                })}
          </p>
        )}
      </Show>
    </div>
  )
}


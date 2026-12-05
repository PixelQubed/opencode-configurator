/**
 * Layout for the configurator's own elements, modelled on the native Settings pages: pill tabs, bordered cards of
 * rows and a save bar. Colours, fonts and radii come from the app's theme tokens only, so the page follows the
 * user's theme; every class is prefixed `cfg-`. Adapted from OpenCode Extension Manager (src/gui/styles.ts, MIT).
 */
const border = "var(--v2-border-border-muted, rgba(127, 127, 127, 0.2))"
const muted = "var(--v2-text-text-muted, #8f8f8f)"
const warn = "color-mix(in srgb, var(--v2-state-fg-warning) 55%, var(--v2-text-text-base))"
const success = "color-mix(in srgb, var(--v2-state-fg-success) 80%, var(--v2-text-text-base))"
const danger = "var(--v2-state-fg-danger, #e5484d)"
const info = "var(--v2-state-fg-info, #3e9bf5)"
const accent = "var(--v2-text-text-accent, #8e7cf0)"
const focus = "2px solid var(--v2-border-border-focus, Highlight)"
const layer1 = "var(--v2-background-bg-layer-01, transparent)"
const layer2 = "var(--v2-background-bg-layer-02, rgba(127, 127, 127, 0.14))"
const tone = (selector: string, name: string, colour: string) => `${selector}[data-tone="${name}"] { color: ${colour}; background: color-mix(in srgb, ${colour} 13%, transparent); }`

export const styles = `
.cfg-page { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.cfg-section { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.cfg-tabs { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }

/* Scope and file */
.cfg-scope { display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: flex-end; min-width: 0; }
.cfg-scope-field { display: flex; flex-direction: column; gap: 4px; flex: 1 1 240px; min-width: 0; }
.cfg-scope-meta { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; flex: 1 1 100%; min-width: 0; }

/* Pill tabs */
.cfg-segmented { display: inline-flex; align-items: center; gap: 2px; flex-wrap: wrap; }
.cfg-segmented button {
  display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 10px; border: 0; border-radius: 6px;
  font: inherit; font-size: 12.5px; color: ${muted}; background: transparent; cursor: pointer; white-space: nowrap;
}
.cfg-segmented button:hover { color: var(--v2-text-text-base); }
.cfg-segmented button[aria-selected="true"] { color: var(--v2-text-text-base); background: var(--v2-background-bg-layer-03, rgba(127, 127, 127, 0.18)); font-weight: 530; }
.cfg-segmented button:focus-visible { outline: ${focus}; outline-offset: 1px; }
.cfg-count {
  min-width: 16px; height: 16px; padding: 0 4px; border-radius: 8px; box-sizing: border-box; font-size: 10.5px;
  display: inline-flex; align-items: center; justify-content: center; font-variant-numeric: tabular-nums; background: ${layer2}; color: ${muted};
}
.cfg-count[data-tone="warn"] { color: ${warn}; }

/* Cards and rows */
.cfg-card { display: flex; flex-direction: column; min-width: 0; border-radius: 10px; border: 0.5px solid ${border}; background: ${layer1}; }
.cfg-pad { padding: 12px 14px; gap: 8px; }
.cfg-rows { display: flex; flex-direction: column; min-width: 0; }
.cfg-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px 16px; padding: 10px 14px; flex-wrap: wrap; min-width: 0; }
.cfg-card > * + *, .cfg-rows > * + * { border-top: 0.5px solid ${border}; }
.cfg-row-text { flex: 1 1 240px; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.cfg-row-control { display: flex; align-items: center; gap: 6px; flex: 0 1 320px; min-width: 0; justify-content: flex-end; flex-wrap: wrap; }
.cfg-row-control > .cfg-input { flex: 1 1 200px; }
.cfg-row[data-wide] .cfg-row-control { flex: 1 1 100%; justify-content: flex-start; flex-wrap: nowrap; align-items: flex-start; }
.cfg-row[data-wide] .cfg-row-control > :first-child { flex: 1 1 auto; min-width: 0; }
.cfg-row[data-changed] > .cfg-row-text > .cfg-label::after, .cfg-group[data-changed] > .cfg-group-head > .cfg-label::after {
  content: ""; width: 6px; height: 6px; border-radius: 999px; background: ${info};
}
.cfg-group { display: flex; flex-direction: column; min-width: 0; padding: 10px 0 0; }
.cfg-group-head { display: flex; flex-direction: column; gap: 2px; padding: 0 14px 8px; }
.cfg-group-body { margin: 0 0 0 14px; border-left: 2px solid ${border}; }
.cfg-label { font-size: 13px; font-weight: 500; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; color: var(--v2-text-text-base); }
.cfg-heading { margin: 0; font-size: 12.5px; font-weight: 550; color: var(--v2-text-text-base); }
.cfg-help { font-size: 12px; color: ${muted}; line-height: 1.4; overflow-wrap: anywhere; margin: 0; }
.cfg-origin { font-size: 12px; line-height: 1.4; overflow-wrap: anywhere; color: ${muted}; }
.cfg-origin[data-state="overridden"], .cfg-origin[data-state="elsewhere"] { color: ${warn}; }
.cfg-issue { font-size: 12px; color: ${danger}; overflow-wrap: anywhere; }
.cfg-issue[data-tone="warn"] { color: ${warn}; }
.cfg-bare { display: flex; flex-direction: column; gap: 6px; min-width: 0; }

/* Inputs */
.cfg-input {
  box-sizing: border-box; height: 28px; min-width: 0; width: 100%; padding: 0 8px; border-radius: 6px; font: inherit; font-size: 12.5px;
  color: inherit; background: var(--v2-background-bg-base, transparent); border: 0.5px solid var(--v2-border-border-base, ${border});
}
.cfg-input:focus-visible { outline: ${focus}; outline-offset: 1px; }
.cfg-input[aria-invalid="true"] { border-color: ${danger}; }
.cfg-textarea { height: auto; padding: 6px 8px; resize: vertical; line-height: 1.45; }
.cfg-json { display: flex; flex-direction: column; gap: 4px; width: 100%; min-width: 0; }
.cfg-list { display: flex; flex-direction: column; gap: 4px; width: 100%; }
.cfg-list > div { display: flex; align-items: center; gap: 4px; }
.cfg-map > div > .cfg-input:first-child { flex: 0 1 40%; }

/* Collections, lists of objects, unions */
.cfg-collection, .cfg-items, .cfg-union, .cfg-model, .cfg-rules, .cfg-tester { display: flex; flex-direction: column; gap: 6px; width: 100%; min-width: 0; }
.cfg-entry { border-radius: 8px; border: 0.5px solid ${border}; background: var(--v2-background-bg-base, transparent); min-width: 0; }
.cfg-entry > summary { display: flex; align-items: center; gap: 8px; padding: 4px 6px 4px 10px; cursor: pointer; list-style: none; min-width: 0; }
.cfg-entry > summary::-webkit-details-marker { display: none; }
.cfg-entry > summary::before { content: "›"; color: ${muted}; transition: transform 0.1s; }
.cfg-entry[open] > summary::before { transform: rotate(90deg); }
.cfg-entry > summary:focus-visible { outline: ${focus}; outline-offset: 1px; border-radius: 8px; }
.cfg-entry-name { font-weight: 530; font-size: 12.5px; }
.cfg-entry-summary { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cfg-entry-body { border-top: 0.5px solid ${border}; }
.cfg-entry-body > .cfg-rows > *, .cfg-entry-body > * + * { border-top: 0.5px solid ${border}; }
.cfg-add { display: flex; align-items: center; gap: 6px; }
.cfg-add > .cfg-input { flex: 0 1 260px; }
.cfg-item { border-radius: 8px; border: 0.5px solid ${border}; padding: 4px 0 0; min-width: 0; }
.cfg-item-head { display: flex; align-items: center; gap: 4px; padding: 0 6px 0 12px; }
.cfg-item > .cfg-bare { padding: 6px 12px 10px; }
.cfg-union > .cfg-bare > .cfg-rows { border: 0.5px solid ${border}; border-radius: 8px; }
.cfg-model-row { display: flex; align-items: center; gap: 6px; min-width: 0; flex-wrap: wrap; }
.cfg-model-row > * { flex: 1 1 200px; min-width: 0; }
.cfg-model-row > :last-child { flex: 0 0 auto; }

/* Permission rules */
.cfg-rules-head, .cfg-rule { display: grid; grid-template-columns: 24px minmax(90px, 1fr) minmax(120px, 2fr) minmax(90px, 0.9fr) auto; gap: 6px; align-items: center; }
.cfg-rules-head { font-size: 11.5px; color: ${muted}; }
.cfg-rule-index { text-align: end; font-variant-numeric: tabular-nums; }
.cfg-rule-actions { display: flex; gap: 2px; }
.cfg-rule-note { grid-column: 2 / -1; }
.cfg-rule[data-finding] .cfg-input { border-style: dashed; }
.cfg-effective { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 2px; counter-reset: rule; }
.cfg-effective li { display: flex; align-items: center; gap: 8px; padding: 3px 6px; border-radius: 6px; font-size: 12px; min-width: 0; }
.cfg-effective li::before { counter-increment: rule; content: counter(rule); color: ${muted}; min-width: 20px; text-align: end; font-variant-numeric: tabular-nums; }
.cfg-effective li[data-mine] { background: color-mix(in srgb, ${info} 8%, transparent); }
.cfg-effective li[data-finding] { opacity: 0.6; text-decoration: line-through; text-decoration-color: ${muted}; }
.cfg-tester-row { display: grid; grid-template-columns: minmax(120px, 1fr) minmax(100px, 1fr) minmax(140px, 2fr); gap: 6px; }
.cfg-decision { margin: 0; font-size: 12.5px; font-weight: 500; }
.cfg-decision[data-effect="allow"] { color: ${success}; }
.cfg-decision[data-effect="deny"] { color: ${danger}; }
.cfg-decision[data-effect="ask"] { color: ${warn}; }

/* Tags */
.cfg-tag {
  display: inline-flex; align-items: center; gap: 4px; height: 18px; padding: 0 6px; border-radius: 5px; box-sizing: border-box;
  font-size: 11px; font-weight: 500; line-height: 1; white-space: nowrap; color: ${muted}; background: ${layer2};
}
.cfg-tag:focus-visible { outline: ${focus}; outline-offset: 1px; }
${tone(".cfg-tag", "success", success)}
${tone(".cfg-tag", "danger", danger)}
${tone(".cfg-tag", "warn", warn)}
${tone(".cfg-tag", "info", info)}
${tone(".cfg-tag", "accent", accent)}

/* Shared text */
.cfg-mono { font-family: var(--v2-font-family-code, ui-monospace, monospace); font-size: 11.5px; overflow-wrap: anywhere; }
.cfg-muted { color: ${muted}; font-size: 12px; margin: 0; }
.cfg-prose { margin: 0; font-size: 12.5px; line-height: 1.5; overflow-wrap: anywhere; }
.cfg-grow { flex: 1 1 220px; min-width: 0; }
.cfg-spacer { flex: 1; }
.cfg-facts { display: block; margin-top: 2px; }
.cfg-catalogue { margin-top: 10px; }
.cfg-catalogue ul { list-style: none; margin: 4px 0 0; padding: 0; display: grid; gap: 6px; }
.cfg-catalogue li { padding: 6px 8px; border-radius: 6px; border: 1px solid ${border}; }
.cfg-mcp { display: grid; gap: 4px; margin-bottom: 8px; }
.cfg-mcp-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.cfg-empty { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 22px 12px; color: ${muted}; font-size: 12.5px; text-align: center; margin: 0; }
.cfg-banner { margin: 0; padding: 8px 12px; border-radius: 8px; font-size: 12.5px; line-height: 1.45; overflow-wrap: anywhere; border: 0.5px solid ${border}; background: ${layer1}; }
.cfg-banner[data-tone="warn"] { color: ${warn}; border-color: color-mix(in srgb, var(--v2-state-fg-warning) 35%, transparent); }
.cfg-banner[data-tone="danger"] { color: ${danger}; border-color: color-mix(in srgb, ${danger} 35%, transparent); }
.cfg-banner[data-tone="info"] { border-color: color-mix(in srgb, ${info} 35%, transparent); }

/* Save bar and preview */
.cfg-savebar {
  position: sticky; bottom: 8px; z-index: 2; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 8px 10px 8px 14px;
  border-radius: 10px; font-size: 12.5px; border: 0.5px solid var(--v2-border-border-base, ${border});
  background: var(--v2-background-bg-layer-02, var(--v2-background-bg-base)); box-shadow: 0 4px 16px rgba(0, 0, 0, 0.18);
}
.cfg-savebar [data-tone="warn"] { color: ${warn}; }
.cfg-preview { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.cfg-diff {
  margin: 0; max-height: 50vh; overflow: auto; padding: 8px 0; border-radius: 8px; border: 0.5px solid ${border};
  font-family: var(--v2-font-family-code, ui-monospace, monospace); font-size: 11.5px; line-height: 1.5;
}
.cfg-diff > div { padding: 0 10px; white-space: pre; }
.cfg-diff > div > span { display: inline-block; width: 1.4em; color: ${muted}; }
.cfg-diff > div[data-kind="add"] { background: color-mix(in srgb, var(--v2-state-fg-success) 14%, transparent); }
.cfg-diff > div[data-kind="remove"] { background: color-mix(in srgb, ${danger} 14%, transparent); }
.cfg-diff > div[data-kind="gap"] { color: ${muted}; }

/* Sources, diagnostics, history */
.cfg-sources, .cfg-history { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 10px; }
.cfg-sources > li, .cfg-history > li { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.cfg-sources > li:not([data-read]) { opacity: 0.75; }
.cfg-source-head { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; min-width: 0; }
.cfg-diagnostics { margin: 0; padding: 0; list-style: none; }
.cfg-diagnostics > li { display: flex; align-items: flex-start; gap: 10px; padding: 10px 14px; min-width: 0; }
.cfg-changes { margin: 0; padding: 0 0 0 14px; font-size: 12px; }
.cfg-service { display: flex; flex-direction: column; gap: 8px; min-width: 0; }

@media (max-width: 560px) {
  .cfg-rules-head { display: none; }
  .cfg-rule { grid-template-columns: 20px 1fr; }
  .cfg-rule > :not(.cfg-rule-index) { grid-column: 2; }
  .cfg-tester-row { grid-template-columns: 1fr; }
}
`

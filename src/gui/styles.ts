/**
 * Layout for the configurator's own elements, matched to the native Settings pages of OpenCode Desktop 2.4.5 (their
 * stylesheet's metrics: 13px titles and descriptions, lists inset 20px with 16-20px rows, pill tabs 24px high,
 * sections 32px apart, 28px inputs 280px wide). Colours, fonts and radii come from the app's theme tokens only, so the
 * page follows the user's theme; every class is prefixed `cfg-`. Adapted from OpenCode Extension Manager
 * (src/gui/styles.ts, MIT).
 */
const border = "var(--v2-border-border-base, rgba(127, 127, 127, 0.2))"
const borderMuted = "var(--v2-border-border-muted, rgba(127, 127, 127, 0.2))"
const muted = "var(--v2-text-text-muted, #8f8f8f)"
const warn = "color-mix(in srgb, var(--v2-state-fg-warning) 55%, var(--v2-text-text-base))"
const success = "color-mix(in srgb, var(--v2-state-fg-success) 80%, var(--v2-text-text-base))"
const danger = "var(--v2-state-fg-danger, #e5484d)"
const info = "var(--v2-state-fg-info, #3e9bf5)"
const accent = "var(--v2-text-text-accent, #8e7cf0)"
const focus = "2px solid var(--v2-border-border-focus, Highlight)"
const layer1 = "var(--v2-background-bg-layer-01, transparent)"
const layer2 = "var(--v2-background-bg-layer-02, rgba(127, 127, 127, 0.14))"
const layer3 = "var(--v2-background-bg-layer-03, rgba(127, 127, 127, 0.18))"
const tone = (selector: string, name: string, colour: string) => `${selector}[data-tone="${name}"] { color: ${colour}; background: color-mix(in srgb, ${colour} 13%, transparent); }`

export const styles = `
.cfg-page { display: flex; flex-direction: column; gap: 24px; min-width: 0; container: cfg-page / inline-size; }
.cfg-body { display: flex; flex-direction: column; gap: 24px; min-width: 0; }
.cfg-section { display: flex; flex-direction: column; gap: 32px; min-width: 0; }

/* Toolbar and search */
.cfg-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 20px; min-width: 0; }
.cfg-tb-group { display: flex; align-items: center; gap: 4px; min-width: 0; }
.cfg-tb-label { font-size: 12px; line-height: 16px; color: ${muted}; }
.cfg-tip { display: flex; flex-direction: column; gap: 2px; max-width: 420px; overflow-wrap: anywhere; }
.cfg-search-box { position: relative; flex: 1 1 220px; min-width: 160px; max-width: 380px; margin-inline-start: auto; }
.cfg-results {
  position: absolute; z-index: 20; inset-inline: 0; top: calc(100% + 4px); margin: 0; padding: 4px; list-style: none; max-height: 380px; overflow: auto;
  border-radius: 8px; background-color: var(--v2-background-bg-base, Canvas); background-image: linear-gradient(${layer2}, ${layer2});
  box-shadow: var(--v2-elevation-raised, 0 8px 24px rgba(0, 0, 0, 0.25)), inset 0 0 0 0.5px ${borderMuted};
}
.cfg-results li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2px 12px; padding: 8px 10px; border-radius: 6px; cursor: pointer; }
.cfg-results li[data-active] { background: ${layer3}; }
.cfg-result-title { font-size: 13px; font-weight: 530; line-height: 18px; min-width: 0; }
.cfg-result-where { font-size: 12px; line-height: 18px; color: ${muted}; text-align: end; max-width: 14em; overflow-wrap: anywhere; }
.cfg-result-key { grid-column: 1 / -1; }
.cfg-result-help { grid-column: 1 / -1; font-size: 12px; line-height: 16px; color: ${muted}; overflow-wrap: anywhere; }
.cfg-result-none { padding: 10px; font-size: 13px; color: ${muted}; cursor: default; }
.cfg-visually-hidden { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
.cfg-page [data-cfg-path]:focus { outline: none; }
.cfg-page [data-cfg-flash] { animation: cfg-flash 2.2s ease-out; border-radius: 6px; }
@keyframes cfg-flash { from { background: color-mix(in srgb, ${info} 24%, transparent); } to { background: transparent; } }

/* Provenance inspection */
.cfg-inspect { display: flex; flex-direction: column; gap: 14px; min-width: 0; font-size: 13px; line-height: 20px; }
.cfg-inspect-head { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; }
.cfg-i-facts { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 8px 16px; margin: 0; }
.cfg-i-facts dt { color: ${muted}; }
.cfg-i-facts dd { display: flex; flex-direction: column; gap: 2px; margin: 0; min-width: 0; overflow-wrap: anywhere; }
.cfg-i-sources { display: flex; flex-direction: column; margin: 0; padding: 0; list-style: none; border-radius: 8px; background: ${layer2}; box-shadow: inset 0 0 0 0.5px ${borderMuted}; }
.cfg-i-sources li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; padding: 12px 16px; min-width: 0; }
.cfg-i-sources li + li { border-top: 0.5px solid ${borderMuted}; }
.cfg-i-sources li[data-role="wins"] { box-shadow: inset 2px 0 0 ${info}; }
.cfg-i-sources li[data-role="unset"] .cfg-i-source-name { color: ${muted}; }
.cfg-i-source-text { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1 1 260px; }
.cfg-i-source-name { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-weight: 530; }
.cfg-i-source-path, .cfg-i-source-value { overflow-wrap: anywhere; font-size: 12px; line-height: 16px; }
.cfg-i-source-role { font-size: 12px; line-height: 16px; color: ${muted}; }
.cfg-i-source-role[data-role="wins"] { color: ${info}; }
.cfg-i-source-role[data-role="replaced"] { color: ${warn}; }
.cfg-i-source-actions { display: flex; gap: 6px; flex-wrap: wrap; }

/* Sections: a heading over a list, as the native pages */
.cfg-sec { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
.cfg-sec-head { display: flex; align-items: center; gap: 8px; min-width: 0; }
.cfg-sec-head + .cfg-help { margin-top: -10px; }
.cfg-sec-title { margin: 0; font-size: 13px; font-weight: 530; line-height: 16px; color: var(--v2-text-text-base); }

/* Pill tabs, as the native sub-tabs (Settings › Extensions): one line, scrolling when narrow */
.cfg-tabs {
  display: flex; align-items: flex-start; gap: 6px; height: 32px; padding-bottom: 8px; box-sizing: border-box; min-width: 0;
  overflow-x: auto; scrollbar-width: none; border-bottom: 1px solid ${border};
}
.cfg-tabs::-webkit-scrollbar { display: none; }
.cfg-tabs button {
  display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; box-sizing: border-box; height: 24px; padding: 0 8px;
  border: 0.5px solid transparent; border-radius: 6px; font: inherit; font-size: 13px; font-weight: 440; line-height: 16px;
  letter-spacing: -0.04px; color: ${muted}; background: transparent; cursor: pointer; white-space: nowrap;
}
.cfg-tabs button:hover, .cfg-tabs button[aria-selected="true"] { color: var(--v2-text-text-base); background: ${layer3}; border-color: ${borderMuted}; }
.cfg-tabs button:focus-visible { outline: ${focus}; outline-offset: -2px; }
.cfg-count {
  min-width: 16px; height: 16px; padding: 0 4px; border-radius: 8px; box-sizing: border-box; font-size: 11px;
  display: inline-flex; align-items: center; justify-content: center; font-variant-numeric: tabular-nums; background: ${layer2}; color: ${muted};
}
.cfg-count[data-tone="warn"] { color: ${warn}; }

/* Lists and rows. Wide-row rules use child selectors: rows nested in a wide row (a collection's entries) keep their own layout. */
.cfg-card { display: flex; flex-direction: column; min-width: 0; border-radius: 8px; padding-inline: 20px; background: ${layer1}; box-shadow: inset 0 0 0 0.5px ${borderMuted}; }
.cfg-pad { padding-block: 16px; gap: 12px; }
.cfg-rows { display: flex; flex-direction: column; min-width: 0; }
.cfg-card > * + *, .cfg-rows > * + * { border-top: 0.5px solid ${border}; }
.cfg-pad > * + * { border-top: 0; }
.cfg-row { display: flex; align-items: center; justify-content: space-between; gap: 12px 24px; padding-block: 18px; flex-wrap: wrap; min-width: 0; }
.cfg-row-text { flex: 1 1 260px; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
.cfg-row-control { display: flex; align-items: center; gap: 4px; flex: 0 1 auto; max-width: 100%; min-width: 0; justify-content: flex-end; }
.cfg-row-control > .cfg-input { flex: 0 1 280px; width: 280px; }
/* Inside a box the row is narrower: a smaller input leaves the description a readable column. */
.cfg-group .cfg-row-control > .cfg-input, .cfg-entry-body .cfg-row-control > .cfg-input { flex-basis: 240px; width: 240px; }
/* A text box grows with a long value (up to a limit) rather than cutting it off. */
@supports (field-sizing: content) {
  .cfg-row-control > input.cfg-input:not([type="number"]) { field-sizing: content; flex: 0 1 auto; width: auto; min-width: 280px; max-width: min(100%, 440px); }
  :is(.cfg-group, .cfg-entry-body) .cfg-row-control > input.cfg-input:not([type="number"]) { min-width: 240px; }
}
.cfg-row[data-wide] { align-items: flex-start; position: relative; }
/* A wide setting's undo sits beside its title, at the row's end, not after its editor. */
.cfg-row[data-wide]:not(:has(> .cfg-row-control > .cfg-union > :only-child)) > .cfg-row-text { padding-inline-end: 32px; }
.cfg-row[data-wide]:not(:has(> .cfg-row-control > .cfg-union > :only-child)) > .cfg-row-control > .cfg-reset { position: absolute; top: 14px; inset-inline-end: 0; }
.cfg-row[data-wide] > .cfg-row-control { flex: 1 1 100%; justify-content: flex-start; align-items: flex-start; }
.cfg-row[data-wide] > .cfg-row-control > :first-child { flex: 1 1 auto; min-width: 0; }
/* A union showing only its form choice is one drop-down: it sits at the end of the row, as any other. */
.cfg-row[data-wide]:has(> .cfg-row-control > .cfg-union > :only-child) { align-items: center; }
.cfg-row[data-wide] > .cfg-row-control:has(> .cfg-union > :only-child) { flex: 0 1 auto; justify-content: flex-end; align-items: center; }
.cfg-row[data-wide] > .cfg-row-control > .cfg-union:has(> :only-child) { flex: 0 1 auto; width: auto; }
.cfg-reset { display: inline-flex; flex-shrink: 0; }
.cfg-reset[data-idle] { visibility: hidden; }
.cfg-row[data-changed] > .cfg-row-text > .cfg-label::after, .cfg-group[data-changed] > .cfg-group-head > .cfg-label::after {
  content: ""; width: 6px; height: 6px; border-radius: 999px; background: ${info};
}
/* An object with its own settings is a closed box: heading, a rule, then its rows. Boxes inside boxes step up a layer. */
.cfg-group { display: flex; flex-direction: column; min-width: 0; margin-block: 16px; padding-inline: 20px; border-radius: 8px; background: ${layer2}; box-shadow: inset 0 0 0 1px ${border}; }
.cfg-group .cfg-group { background: ${layer3}; }
/* Inside, 20px at the sides and 18px above and below, as a card and its rows. Outside, a box at the start or end of its
   container is 20px from that edge, as from the sides; between a box and a row, 16px. A box carries its own outline,
   so neither it nor the row after it draws the list's divider. */
.cfg-group-head { display: flex; flex-direction: column; gap: 6px; padding-block: 18px; }
.cfg-group-body { min-width: 0; border-top: 0.5px solid ${border}; }
.cfg-group-body > .cfg-rows > .cfg-row:first-child { border-top: 0; }
.cfg-rows > .cfg-group, .cfg-rows > .cfg-group + *, .cfg-card > .cfg-group, .cfg-card > .cfg-group + * { border-top: 0; }
.cfg-rows > .cfg-group:first-child { margin-top: 20px; }
.cfg-rows > .cfg-group:last-child { margin-bottom: 20px; }
.cfg-card > .cfg-group:first-child, .cfg-card > .cfg-rows:first-child > .cfg-group:first-child { margin-top: 20px; }
.cfg-card > .cfg-group:last-child, .cfg-card > .cfg-rows:last-child > .cfg-group:last-child { margin-bottom: 20px; }
.cfg-label { font-size: 13px; font-weight: 530; line-height: 16px; letter-spacing: -0.04px; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; color: var(--v2-text-text-base); }
.cfg-heading { margin: 0; font-size: 13px; font-weight: 530; line-height: 16px; color: var(--v2-text-text-base); }
.cfg-help { font-size: 13px; font-weight: 440; color: ${muted}; line-height: 20px; overflow-wrap: anywhere; margin: 0; }
/* Wider than the app's own column (a layout plugin), a description still stops at a readable line length. */
.cfg-row-text > .cfg-help, .cfg-group-head > .cfg-help { max-width: 110ch; }
.cfg-example code { font-size: 12px; padding: 0 4px; border-radius: 4px; background: ${layer2}; color: var(--v2-text-text-base); }
.cfg-docs { display: inline-flex; margin-block: -4px; margin-inline-start: -2px; }
/* The title carries where the value comes from as its tooltip (form.tsx): it reads as the title, with a dotted
   underline on hover to say there is more. */
.cfg-title { all: unset; cursor: help; border-radius: 3px; text-decoration: underline dotted transparent; text-underline-offset: 3px; }
button.cfg-title { cursor: pointer; }
.cfg-title:hover { text-decoration-color: ${muted}; }
.cfg-title:focus-visible { outline: ${focus}; outline-offset: 2px; }
.cfg-tip-key { font-size: 12px; opacity: 0.85; }
.cfg-tip-state { font-weight: 600; }
.cfg-tip-state[data-tone="info"] { color: ${info}; }
.cfg-tip-state[data-tone="warn"] { color: ${warn}; }
.cfg-tip-state[data-tone="accent"] { color: ${accent}; }
/* A setting's other tags (Required, Modified) appear while the pointer is over its own box (a row, or a box's heading
   and edges, not the settings nested inside it) or focus is inside it. Hidden, not removed, so nothing moves. */
.cfg-tags { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.cfg-tags .cfg-tag { opacity: 0; transition: opacity 0.12s; }
.cfg-row:is(:hover, :focus-within):not(:has(> .cfg-row-control :is(.cfg-row, .cfg-group):is(:hover, :focus-within))) > .cfg-row-text .cfg-tags .cfg-tag,
.cfg-group:is(:hover, :focus-within):not(:has(> .cfg-group-body :is(:hover, :focus-within))) > .cfg-group-head .cfg-tags .cfg-tag { opacity: 1; }
.cfg-meta { display: flex; align-items: baseline; flex-wrap: wrap; gap: 2px 8px; font-size: 12px; line-height: 16px; color: ${muted}; margin: 0; min-width: 0; overflow-wrap: anywhere; }
.cfg-origin { font-size: 12px; line-height: 16px; overflow-wrap: anywhere; color: ${muted}; }
.cfg-origin[data-state="overridden"], .cfg-origin[data-state="elsewhere"] { color: ${warn}; }
.cfg-issue { font-size: 12px; line-height: 16px; color: ${danger}; overflow-wrap: anywhere; }
.cfg-issue[data-tone="warn"] { color: ${warn}; }
.cfg-bare { display: flex; flex-direction: column; gap: 8px; min-width: 0; }

/* Inputs, as the native text input */
.cfg-input {
  box-sizing: border-box; height: 28px; min-width: 0; width: 100%; padding: 0 8px; border: 0; border-radius: 6px; font: inherit; font-size: 13px;
  color: inherit; background: var(--v2-background-bg-base, transparent); box-shadow: var(--v2-elevation-input, inset 0 0 0 0.5px ${border});
  outline: 1px solid transparent; outline-offset: -1px;
}
.cfg-input:focus-visible, .cfg-input:focus { outline-color: var(--v2-border-border-focus, Highlight); box-shadow: none; }
.cfg-input[aria-invalid="true"] { outline-color: ${danger}; box-shadow: none; }
.cfg-textarea { height: auto; padding: 6px 8px; resize: vertical; line-height: 1.45; }
.cfg-search { width: 100%; }
.cfg-json { display: flex; flex-direction: column; gap: 4px; width: 100%; min-width: 0; }
.cfg-list { display: flex; flex-direction: column; gap: 6px; width: 100%; }
.cfg-list > div { display: flex; align-items: center; gap: 6px; }
.cfg-map > div > .cfg-input:first-child { flex: 0 1 40%; }

/* Collections, lists of objects, unions */
.cfg-collection, .cfg-items, .cfg-union, .cfg-model, .cfg-rules, .cfg-tester { display: flex; flex-direction: column; gap: 8px; width: 100%; min-width: 0; }
.cfg-entry { border-radius: 8px; box-shadow: inset 0 0 0 0.5px ${border}; background: var(--v2-background-bg-base, transparent); min-width: 0; }
.cfg-entry > summary { display: flex; align-items: center; gap: 8px; min-height: 36px; box-sizing: border-box; padding: 4px 8px 4px 12px; cursor: pointer; list-style: none; min-width: 0; }
.cfg-entry > summary::-webkit-details-marker { display: none; }
.cfg-entry > summary::before { content: "›"; color: ${muted}; transition: transform 0.1s; }
.cfg-entry[open] > summary::before { transform: rotate(90deg); }
.cfg-entry > summary:focus-visible { outline: ${focus}; outline-offset: -2px; border-radius: 8px; }
.cfg-entry-name { font-weight: 530; font-size: 13px; }
.cfg-entry-summary { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cfg-entry-body { border-top: 0.5px solid ${border}; padding: 0 20px; }
.cfg-entry-body > .cfg-rows > * + *, .cfg-entry-body > * + * { border-top: 0.5px solid ${border}; }
.cfg-entry-body > .cfg-rows > .cfg-group, .cfg-entry-body > .cfg-rows > .cfg-group + * { border-top: 0; }
.cfg-entry-body > .cfg-facts { padding-block: 12px; margin: 0; }
.cfg-entry-body > .cfg-mcp { padding-block: 12px; margin: 0; }
.cfg-entry-body > .cfg-effective { padding-block: 8px; }
.cfg-add { display: flex; align-items: center; gap: 6px; }
.cfg-add > .cfg-input { flex: 0 1 280px; }
.cfg-fold > summary { cursor: pointer; font-size: 12px; color: ${muted}; padding-block: 4px; }
.cfg-fold > summary:focus-visible { outline: ${focus}; outline-offset: 2px; border-radius: 4px; }
.cfg-fold[open] > summary { margin-bottom: 4px; }
.cfg-known { display: flex; flex-direction: column; gap: 8px; padding-top: 4px; }
.cfg-item { border-radius: 8px; box-shadow: inset 0 0 0 0.5px ${border}; padding-top: 6px; min-width: 0; }
.cfg-item-head { display: flex; align-items: center; gap: 4px; padding: 2px 8px 0 20px; }
.cfg-item > .cfg-bare { padding: 0 20px 12px; }
.cfg-union > .cfg-bare > .cfg-rows { box-shadow: inset 0 0 0 0.5px ${border}; border-radius: 8px; padding-inline: 20px; }
/* The model, its variant and the switch to typing sit together, from the start of the row. */
.cfg-model-row { display: flex; align-items: center; justify-content: flex-start; gap: 6px; min-width: 0; flex-wrap: wrap; }
.cfg-model-row > * { flex: 0 1 auto; min-width: 0; }
.cfg-model-row > .cfg-input { flex: 1 1 280px; max-width: 420px; }

/* Permission rules */
/* Heading and rules share fixed tracks, so each heading sits over its column. The effect bar is inside the content
   edge, in line with the title and the counts above, and the number follows it. */
.cfg-rules-head, .cfg-rule { display: grid; grid-template-columns: 20px minmax(100px, 1fr) minmax(140px, 2fr) minmax(104px, 0.8fr) 80px; gap: 8px; align-items: center; padding-inline-start: 12px; }
.cfg-rules-head { font-size: 12px; color: ${muted}; }
.cfg-rules-head > :first-child { text-align: end; }
.cfg-rule { position: relative; }
.cfg-rule[data-effect]::before { content: ""; position: absolute; inset-block: 4px; inset-inline-start: 0; width: 3px; border-radius: 2px; background: ${muted}; }
.cfg-rule[data-effect="allow"]::before { background: ${success}; }
.cfg-rule[data-effect="ask"]::before { background: ${warn}; }
.cfg-rule[data-effect="deny"]::before { background: ${danger}; }
.cfg-effects { display: flex; gap: 6px; margin: 0; }
.cfg-tag[data-effect="allow"] { color: ${success}; background: color-mix(in srgb, ${success} 13%, transparent); }
.cfg-tag[data-effect="ask"] { color: ${warn}; background: color-mix(in srgb, ${warn} 13%, transparent); }
.cfg-tag[data-effect="deny"] { color: ${danger}; background: color-mix(in srgb, ${danger} 13%, transparent); }
.cfg-rule-index { text-align: end; font-variant-numeric: tabular-nums; }
.cfg-rule-actions { display: flex; gap: 2px; justify-content: flex-end; }
.cfg-rule-note { grid-column: 2 / -1; }
.cfg-rule[data-finding] .cfg-input { border-style: dashed; }
.cfg-effective { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 2px; counter-reset: rule; }
.cfg-effective li { display: grid; grid-template-columns: 20px 48px minmax(64px, 0.6fr) minmax(0, 2fr) auto; align-items: center; gap: 8px; padding: 4px 8px; border-radius: 6px; font-size: 12.5px; line-height: 20px; min-width: 0; }
.cfg-effective li::before { counter-increment: rule; content: counter(rule); color: ${muted}; min-width: 20px; text-align: end; font-variant-numeric: tabular-nums; }
.cfg-effective li > .cfg-tag { justify-content: center; text-align: center; }
.cfg-effective li > .cfg-mono { overflow-wrap: anywhere; min-width: 0; }
.cfg-effective li[data-mine] { background: color-mix(in srgb, ${info} 8%, transparent); }
.cfg-effective li[data-finding] { opacity: 0.6; text-decoration: line-through; text-decoration-color: ${muted}; }
.cfg-tester-row { display: grid; grid-template-columns: minmax(120px, 1fr) minmax(100px, 1fr) minmax(140px, 2fr); gap: 8px; }
.cfg-decision { margin: 0; font-size: 13px; font-weight: 530; }
.cfg-decision[data-effect="allow"] { color: ${success}; }
.cfg-decision[data-effect="deny"] { color: ${danger}; }
.cfg-decision[data-effect="ask"] { color: ${warn}; }

/* Tags */
.cfg-tag {
  display: inline-flex; align-items: center; gap: 4px; height: 20px; padding: 0 6px; border-radius: 4px; box-sizing: border-box;
  font-size: 11.5px; font-weight: 500; line-height: 1; white-space: nowrap; color: ${muted}; background: ${layer2};
}
.cfg-tag:focus-visible { outline: ${focus}; outline-offset: 1px; }
button.cfg-tag { border: 0; font-family: inherit; cursor: pointer; }
button.cfg-tag:hover { filter: brightness(1.15); }
${tone(".cfg-tag", "success", success)}
${tone(".cfg-tag", "danger", danger)}
${tone(".cfg-tag", "warn", warn)}
${tone(".cfg-tag", "info", info)}
${tone(".cfg-tag", "accent", accent)}

/* Shared text */
.cfg-mono { font-family: var(--v2-font-family-code, ui-monospace, monospace); font-size: 12px; overflow-wrap: anywhere; }
.cfg-muted { color: ${muted}; font-size: 12.5px; margin: 0; }
.cfg-prose { margin: 0; font-size: 13px; line-height: 20px; overflow-wrap: anywhere; }
.cfg-grow { flex: 1 1 220px; min-width: 0; }
.cfg-spacer { flex: 1; }
.cfg-facts { display: block; margin-top: 2px; }
/* Tables (the model catalogue): headings over columns, one rule between rows, numbers right-aligned. */
.cfg-table-wrap { overflow-x: auto; min-width: 0; }
.cfg-table { width: 100%; border-collapse: collapse; font-size: 13px; line-height: 20px; }
.cfg-table th { padding: 6px 12px; text-align: start; font-size: 12px; font-weight: 500; line-height: 16px; color: ${muted}; white-space: nowrap; border-bottom: 0.5px solid ${border}; }
.cfg-table td { padding: 12px; vertical-align: top; border-bottom: 0.5px solid ${border}; overflow-wrap: break-word; }
.cfg-table .cfg-nowrap { white-space: nowrap; }
.cfg-table tbody tr:last-child td { border-bottom: 0; }
.cfg-table :is(th, td):first-child { padding-inline-start: 8px; }
.cfg-table :is(th, td):last-child { padding-inline-end: 8px; }
.cfg-table .cfg-num { text-align: end; white-space: nowrap; font-variant-numeric: tabular-nums; }
.cfg-table td.cfg-muted { font-size: 12.5px; }
.cfg-table tr[data-pick] { cursor: pointer; }
.cfg-table tr[data-pick]:hover > td { background: ${layer2}; }
.cfg-table tr[data-current] > td { background: color-mix(in srgb, ${info} 9%, transparent); }
.cfg-table tr[data-current] > td:first-child { box-shadow: inset 2px 0 0 ${info}; }
.cfg-model-cell { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; min-width: 0; }
.cfg-model-name { all: unset; font-weight: 530; border-radius: 3px; overflow-wrap: anywhere; }
button.cfg-model-name { cursor: pointer; }
.cfg-model-name:focus-visible { outline: ${focus}; outline-offset: 2px; }

/* Pill tags: small choices (a reasoning variant, a name the server knows), always on a line of their own. */
.cfg-pills { display: flex; flex-wrap: wrap; gap: 6px; margin: 0; flex-basis: 100%; }
.cfg-model-cell + .cfg-pills { margin-top: 8px; }
.cfg-pill {
  display: inline-flex; align-items: center; gap: 4px; height: 22px; padding: 0 10px; box-sizing: border-box; border-radius: 999px;
  border: 0.5px solid ${border}; background: ${layer2}; color: var(--v2-text-text-base); font: inherit; font-size: 12px; line-height: 1; cursor: pointer; white-space: nowrap;
}
.cfg-pill > [aria-hidden] { color: ${muted}; }
.cfg-pill:hover { background: ${layer3}; }
.cfg-pill[aria-pressed="true"] { color: ${info}; background: color-mix(in srgb, ${info} 16%, transparent); border-color: color-mix(in srgb, ${info} 45%, transparent); }
.cfg-pill:focus-visible { outline: ${focus}; outline-offset: 1px; }

/* An entry's settings it does not set, folded under "More settings". */
.cfg-more { border-top: 0.5px solid ${border}; }
.cfg-rows > .cfg-more:first-child { border-top: 0; }
.cfg-more > summary { display: flex; align-items: center; gap: 6px; padding-block: 14px; cursor: pointer; list-style: none; font-size: 12.5px; color: ${muted}; }
.cfg-more > summary::-webkit-details-marker { display: none; }
.cfg-more > summary::before { content: "›"; transition: transform 0.1s; }
.cfg-more[open] > summary::before { transform: rotate(90deg); }
.cfg-more > summary:hover { color: var(--v2-text-text-base); }
.cfg-more > summary:focus-visible { outline: ${focus}; outline-offset: 2px; border-radius: 4px; }
.cfg-more > .cfg-rows > .cfg-row:first-child { border-top: 0.5px solid ${border}; }
.cfg-mcp { display: grid; gap: 8px; }
.cfg-mcp-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.cfg-empty { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 20px; color: ${muted}; font-size: 13px; text-align: center; margin: 0; }
.cfg-banner { margin: 0; padding: 10px 16px; border-radius: 8px; font-size: 13px; line-height: 20px; overflow-wrap: anywhere; border: 0.5px solid ${border}; background: ${layer1}; }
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
.cfg-pending { flex-direction: column; align-items: stretch; gap: 6px; }
.cfg-pending-main { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.cfg-pending-summary { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 8px; min-width: 0; overflow-wrap: anywhere; }
.cfg-pending-notes { display: flex; flex-direction: column; gap: 2px; margin: 0; padding: 0; list-style: none; }
.cfg-pending-notes li { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; line-height: 18px; color: ${muted}; }
.cfg-pending-notes li > span { min-width: 0; overflow-wrap: anywhere; }
.cfg-pending-notes li[data-tone="danger"] { color: ${danger}; }
.cfg-pending-notes li[data-tone="warn"] { color: ${warn}; }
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
.cfg-sources, .cfg-history { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; }
.cfg-sources > li, .cfg-history > li { display: flex; flex-direction: column; gap: 4px; min-width: 0; padding-block: 12px; }
.cfg-sources > li + li, .cfg-history > li + li { border-top: 0.5px solid ${border}; }
.cfg-pad:has(> .cfg-sources, > .cfg-history) { padding-block: 4px; }
.cfg-sources > li:not([data-read]) { opacity: 0.75; }
.cfg-source-head { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; min-width: 0; }
.cfg-diagnostics { margin: 0; padding-block: 0; list-style: none; }
.cfg-diagnostics > li { display: flex; align-items: flex-start; gap: 12px; padding-block: 16px; min-width: 0; }
.cfg-changes { margin: 0; padding: 0 0 0 14px; font-size: 12px; }

@media (prefers-reduced-motion: reduce) {
  .cfg-entry > summary::before, .cfg-more > summary::before, .cfg-tags .cfg-tag { transition: none; }
  .cfg-page [data-cfg-flash] { animation: none; background: color-mix(in srgb, ${info} 14%, transparent); }
}
/* By the page's own width, not the window's: the settings sidebar takes part of the window. */
@container cfg-page (max-width: 560px) {
  .cfg-rules-head { display: none; }
  .cfg-rule { grid-template-columns: 20px 1fr; }
  .cfg-rule > :not(.cfg-rule-index) { grid-column: 2; }
  .cfg-tester-row { grid-template-columns: 1fr; }
}
`

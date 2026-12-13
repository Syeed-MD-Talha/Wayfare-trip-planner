#!/usr/bin/env node
/**
 * Wayfare trip checker: runs a conversation against the local /api/chat, rebuilds each answer's
 * OpenUI Lang program, parses it with OpenUI's own parser, and checks Wayfare's screen rules.
 *
 *   node scripts/trip-check.mjs "4 days in Bali, $1200, couple" ["Replan day 1: it's raining" ...]
 *   node scripts/trip-check.mjs --file program.oui      (check a saved program, no API call)
 *
 * Options: --url http://localhost:3000  --out <dir> (saves each program as turn-N.oui)
 * Prints one JSON report on stdout. Exit code 1 if any turn has a hard failure.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const lc = require("@openuidev/lang-core");
const spec = require("../src/generated/spec.json");

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  if (i === -1) return fallback;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const url = opt("--url", "http://localhost:3000");
const outDir = opt("--out", null);
const file = opt("--file", null);
const turns = args;

const KNOWN_FUNCTIONS = new Set(
  [
    ...lc
      .generateSystemPrompt({ library: spec, promptOptions: spec.promptOptions })
      .matchAll(/@([A-Z][A-Za-z]+)\(/g),
  ].map((m) => m[1]),
);
for (const f of Object.keys(spec.functions)) KNOWN_FUNCTIONS.add(f);

// Lucide-style icon names that should never appear as visible Badge/Text/Title text.
const ICON_WORDS =
  /^(utensils|camera|car|bed|sparkles|shopping-bag|map-pin|plane|train|bus|sun|cloud(-rain)?|heart|wallet|calendar|gauge|clock|repeat|check|check-circle|circle|info|triangle-alert|battery-low|users?|coffee|landmark|mountain|waves|ticket|hotel|footprints|moon|star|music|ship|bike|tent|palmtree|umbrella|compass|globe|sailboat)$/;

/** Stream one chat request; returns { text, toolCalls, firstTextMs, totalMs, error }. */
async function runTurn(messages) {
  const t0 = Date.now();
  let firstTextMs = null;
  let text = "";
  const toolCalls = [];
  let error = null;
  const res = await fetch(`${url}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ messages, threadId: "trip-check" }),
  });
  if (!res.ok) return { text, toolCalls, firstTextMs, totalMs: Date.now() - t0, error: `HTTP ${res.status}: ${(await res.text()).slice(0, 300)}` };
  const decoder = new TextDecoder();
  let buf = "";
  for await (const chunk of res.body) {
    buf += decoder.decode(chunk, { stream: true });
    let nl;
    while ((nl = buf.indexOf("\n")) !== -1) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line.startsWith("data: {")) continue;
      const ev = JSON.parse(line.slice(6));
      if (ev.type === "text-delta") {
        if (firstTextMs === null) firstTextMs = Date.now() - t0;
        text += ev.delta;
      } else if (ev.type === "tool-input-available") toolCalls.push({ name: ev.toolName, input: ev.input });
      else if (ev.type === "error") error = ev.errorText ?? JSON.stringify(ev);
    }
  }
  return { text, toolCalls, firstTextMs, totalMs: Date.now() - t0, error };
}

/** The program is the OpenUI Lang text; drop any prose or code fences around it. */
function extractProgram(text) {
  const fenced = text.match(/```[a-z-]*\n([\s\S]*?)```/);
  return (fenced ? fenced[1] : text).trim();
}

function check(program) {
  const parser = lc.createParser(spec.schema, "Col");
  const r = parser.parse(program);
  const loopVars = new Set([...program.matchAll(/@\w+\([^"]*?,\s*"([A-Za-z_]\w*)"/g)].map((m) => m[1]));
  const unknownFunctions = [...new Set([...program.matchAll(/@([A-Za-z_]\w*)\(/g)].map((m) => m[1]))].filter(
    (f) => !KNOWN_FUNCTIONS.has(f),
  );
  // Statement names called like functions, e.g. kindIcon(i.kind)
  const defined = new Set([...program.matchAll(/^([A-Za-z_]\w*)\s*=/gm)].map((m) => m[1]));
  const calledStatements = [...new Set([...program.matchAll(/(?<![@\w.$])([a-z]\w*)\(/g)].map((m) => m[1]))].filter((n) =>
    defined.has(n),
  );
  // OpenUI Lang has no JavaScript: arrow functions and list methods break the statement.
  const jsSyntax = [...new Set([...program.matchAll(/=>|\.(map|filter|reduce|forEach|length|join|toFixed)\b\(?/g)].map((m) => m[0]))];
  const iconText = [];
  for (const m of program.matchAll(/\b(Badge|Text|Title|Caption)\("([^"]+)"/g)) {
    if (ICON_WORDS.test(m[2])) iconText.push(`${m[1]}("${m[2]}")`);
  }
  const isItinerary = /\$days\s*=/.test(program);
  const isForm = /\bForm\(/.test(program) && !isItinerary;
  const count = (re) => (program.match(re) ?? []).length;
  // How many times a statement is placed in the tree (appears as an argument somewhere).
  const placements = (name) =>
    name ? count(new RegExp(`[\\[,(]\\s*${name}\\s*[\\],)]`, "g")) : 0;
  const pickerName = program.match(/^(\w+)\s*=\s*DayPicker\(/m)?.[1];
  // Trip data checks use the parser's materialized $days.
  const days = Array.isArray(r.stateDeclarations?.$days) ? r.stateDeclarations.$days : [];
  const dayCount = days.length;
  const itemsOfDay = (d) => (Array.isArray(d?.items) ? d.items : []);
  const stayCount = days.reduce((n, d) => n + itemsOfDay(d).filter((i) => i?.kind === "stay").length, 0);
  const minutes = (t) => {
    const m = /^(\d{1,2}):(\d{2})/.exec(String(t ?? ""));
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  };
  const mealGaps = [];
  for (const d of days) {
    const its = itemsOfDay(d);
    const times = its.map((i) => minutes(i.time)).filter((t) => t !== null);
    if (!times.length) continue;
    const start = Math.min(...times), end = Math.max(...times);
    const food = its.filter((i) => i.kind === "food").map((i) => minutes(i.time)).filter((t) => t !== null);
    const has = (a, b) => food.some((t) => t >= a && t <= b);
    if (start < 600 && !has(0, 660)) mealGaps.push(`day ${d.day}: no breakfast`);
    if (start <= 720 && end >= 840 && !has(660, 900)) mealGaps.push(`day ${d.day}: no lunch`);
    if (end >= 1140 && !has(1020, 1439)) mealGaps.push(`day ${d.day}: no dinner`);
  }
  // Money or budget verdicts typed into visible text (BudgetSummary owns these).
  const moneyText = [
    ...[...program.matchAll(/\b(Title|Text|Caption)\("([^"]*)"/g)].map((m) => m[2]),
    // Every string argument of TripHero (place, subtitle, tags, note).
    ...[...(program.match(/^header\s*=\s*TripHero\((.*)\)\s*$/m)?.[1] ?? "").matchAll(/"([^"]*)"/g)].map((m) => m[1]),
  ]
    .filter((t) => /[$€£¥₹৳]\s?\d|\d[\d,.]*\s?(USD|EUR|GBP|JPY|BDT|INR)\b|over budget|under budget|\btight\b/i.test(t));
  const rootChildren = (program.match(/^root\s*=\s*Col\(\[([^\]]*)\]/m)?.[1] ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  const findings = {
    incomplete: r.meta.incomplete,
    // @Each(list, "x", ...) loop variables are bound at runtime; the parser lists them as unresolved.
    unresolved: [...new Set(r.meta.unresolved)].filter((n) => !loopVars.has(n)),
    orphaned: r.meta.orphaned,
    propErrors: r.meta.errors.map((e) => `${e.statementId}: ${e.component} ${e.message}`),
    unknownFunctions,
    calledStatements,
    jsSyntax,
    iconText,
    kind: isItinerary ? "itinerary" : isForm ? "form" : "other",
  };
  if (isItinerary) {
    Object.assign(findings, {
      dayPickers: count(/\bDayPicker\(/g),
      pickerPlacements: placements(pickerName),
      oldStylePicker: count(/(SegmentedControl|Select)\(\$day\w*/g),
      activityCards: count(/\bActivityCard\(/g),
      budgetSummary: count(/\bBudgetSummary\(/g),
      tripHero: count(/\bTripHero\(/g),
      dayHeader: count(/\bDayHeader\(/g),
      replanBar: count(/\bReplanBar\(/g),
      checklists: count(/\bChecklist\(/g),
      showsAllDaysAtOnce: /@Each\(\$days\s*,\s*"\w+"\s*,\s*(Card|ActivityCard|Col)/.test(program),
      dayCount,
      stayCount,
      mealGaps,
      moneyText,
      rootChildren,
      handMoneyMath: count(/@Sum\(|@GroupBy\(|Chart\(/g),
      hasEstimateNote: /estimate/i.test(program),
    });
  }
  const hard = [];
  if (findings.incomplete) hard.push("program incomplete");
  if (findings.unresolved.length) hard.push(`undefined names: ${findings.unresolved.join(", ")}`);
  if (findings.unknownFunctions.length) hard.push(`unknown @functions: ${findings.unknownFunctions.join(", ")}`);
  if (findings.calledStatements.length) hard.push(`statements called like functions: ${findings.calledStatements.join(", ")}`);
  if (findings.jsSyntax.length) hard.push(`JavaScript syntax: ${findings.jsSyntax.join(", ")}`);
  if (findings.iconText.length) hard.push(`icon names shown as text: ${findings.iconText.join(", ")}`);
  if (isItinerary) {
    const f = findings;
    if (f.dayPickers !== 1 || f.pickerPlacements !== 1 || f.oldStylePicker) hard.push(`day picker: ${f.dayPickers} DayPicker, placed ${f.pickerPlacements}x, ${f.oldStylePicker} old-style`);
    if (f.showsAllDaysAtOnce) hard.push("shows all days at once");
    if (!f.activityCards) hard.push("no ActivityCard");
    if (f.budgetSummary !== 1) hard.push(`BudgetSummary used ${f.budgetSummary}x`);
    if (f.replanBar !== 1) hard.push(`ReplanBar used ${f.replanBar}x`);
    if (f.tripHero !== 1) hard.push(`TripHero used ${f.tripHero}x`);
    if (f.dayHeader !== 1) hard.push(`DayHeader used ${f.dayHeader}x`);
    if (f.checklists < 2) hard.push(`only ${f.checklists} Checklist`);
    if (f.dayCount > 1 && f.stayCount !== f.dayCount - 1) hard.push(`${f.stayCount} stay items for ${f.dayCount - 1} nights`);
    if (f.moneyText.length) hard.push(`money/budget verdict typed in text: ${f.moneyText.map((t) => JSON.stringify(t.slice(0, 80))).join(" | ")}`);
    const expected = ["header", "picker", "dayTitle", "dayCards", "replan", "budget", "lists", "note"];
    const extra = f.rootChildren.filter((c) => !expected.includes(c) && c !== "swaps");
    if (extra.length) hard.push(`root has extra children: ${extra.join(", ")}`);
  }
  const soft = [];
  if (findings.propErrors.length) soft.push(`${findings.propErrors.length} prop errors (renderer drops or ignores them)`);
  if (findings.orphaned.length) soft.push(`unused statements: ${findings.orphaned.join(", ")}`);
  if (isItinerary && findings.mealGaps.length) soft.push(`missing meals: ${findings.mealGaps.join(", ")}`);
  if (isItinerary && findings.handMoneyMath) soft.push(`${findings.handMoneyMath} hand-written @Sum/@GroupBy/Chart (BudgetSummary should do it)`);
  if (isItinerary && !findings.hasEstimateNote) soft.push("no prices-are-estimates note");
  return { findings, hard, soft };
}

async function main() {
  const report = { url, turns: [] };
  if (file) {
    const program = fs.readFileSync(file, "utf8");
    report.turns.push({ file, chars: program.length, ...check(program) });
  } else {
    if (!turns.length) {
      console.error('Usage: node scripts/trip-check.mjs "first message" ["follow-up" ...]');
      process.exit(2);
    }
    const messages = [];
    for (const [i, userText] of turns.entries()) {
      messages.push({ id: `u${i}`, role: "user", parts: [{ type: "text", text: userText }] });
      const res = await runTurn(messages);
      const program = extractProgram(res.text);
      if (outDir) {
        fs.mkdirSync(outDir, { recursive: true });
        fs.writeFileSync(path.join(outDir, `turn-${i + 1}.oui`), program);
      }
      const entry = {
        user: userText,
        error: res.error,
        firstTextMs: res.firstTextMs,
        totalMs: res.totalMs,
        toolCalls: res.toolCalls.map((t) => t.name),
        chars: program.length,
        ...(program ? check(program) : { hard: ["empty answer"], soft: [] }),
      };
      if (res.error) entry.hard = ["stream error: " + res.error, ...(entry.hard ?? [])];
      report.turns.push(entry);
      messages.push({ id: `a${i}`, role: "assistant", parts: [{ type: "text", text: res.text }] });
    }
  }
  report.pass = report.turns.every((t) => t.hard.length === 0);
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.pass ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(2);
});

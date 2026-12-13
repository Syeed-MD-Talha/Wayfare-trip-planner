"use client";

/**
 * Wayfare's own OpenUI components. The model writes one short call per component
 * (e.g. `ActivityCard(i, dayNum, "USD")`) and the code here draws the details, does all the
 * money maths and wires the buttons. That keeps generated programs shallow (deep inline nesting
 * was the main cause of broken screens) and makes totals always correct.
 *
 * Visual parts are built from the Intelligent UI library's own components (Card, Row, Badge,
 * Button, Chart, Slider...) as element nodes, so they look exactly like the rest of the answer.
 */
import {
  defineComponent,
  reactive,
  useIsStreaming,
  useStateField,
  useTriggerAction,
} from "@openuidev/react-lang";
import { useRef } from "react";
import type { CSSProperties, ReactNode } from "react";
import { z } from "zod/v4";

// ---------- helpers ----------

type Props = Record<string, unknown>;

/** An already-evaluated element node, rendered by the library's own component of that name. */
function el(typeName: string, props: Props = {}) {
  return { type: "element" as const, typeName, props, partial: false, hasDynamicProps: false };
}

/** A Button action that sends `message` to the assistant as the user's next turn. */
function ask(message: string) {
  return { steps: [{ type: "continue_conversation" as const, message }] };
}

export type TripItem = {
  time?: string;
  name?: string;
  kind?: string;
  why?: string;
  cost?: number;
  /** Travel minutes to the next stop; 0 for the last stop of the day. */
  next?: number;
  isNew?: boolean;
};

export type TripDay = { day?: number; title?: string; area?: string; items?: TripItem[] };

const KINDS: Record<string, { label: string; icon: string; color: string }> = {
  food: { label: "Food", icon: "utensils", color: "warning" },
  sight: { label: "Sight", icon: "camera", color: "info" },
  activity: { label: "Activity", icon: "sparkles", color: "purple" },
  transport: { label: "Transport", icon: "car", color: "neutral" },
  stay: { label: "Stay", icon: "bed", color: "success" },
  shopping: { label: "Shopping", icon: "shopping-bag", color: "pink" },
};
/** Fixed colours per kind for the spend bar, readable in light and dark themes. */
const KIND_COLORS: Record<string, string> = {
  Stay: "#2bb673",
  Food: "#ff6b2c",
  Activity: "#9b5de5",
  Transport: "#8a817c",
  Sight: "#3b6ff5",
  Shopping: "#ff4d8d",
}
/** Kind colours keyed by the kind id, for timeline dots. */
const KIND_HEX: Record<string, string> = {
  food: KIND_COLORS.Food,
  sight: KIND_COLORS.Sight,
  activity: KIND_COLORS.Activity,
  transport: KIND_COLORS.Transport,
  stay: KIND_COLORS.Stay,
  shopping: KIND_COLORS.Shopping,
};
const kindOf = (kind: unknown) => KINDS[String(kind ?? "").toLowerCase()] ?? KINDS.sight;

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0);

/** Money in the trip currency; any 3-letter code works, anything else is shown as a prefix. */
export function money(amount: number, currency: unknown): string {
  const code = String(currency ?? "USD").trim().toUpperCase();
  if (/^[A-Z]{3}$/.test(code)) {
    try {
      return new Intl.NumberFormat("en", {
        style: "currency",
        currency: code,
        maximumFractionDigits: 0,
      }).format(amount);
    } catch {
      // Unknown code: fall through.
    }
  }
  return `${code} ${Math.round(amount).toLocaleString("en")}`;
}

function itemsOf(days: unknown): TripItem[] {
  if (!Array.isArray(days)) return [];
  return days.flatMap((d: TripDay) => (Array.isArray(d?.items) ? d.items : []));
}

// ---------- ActivityCard ----------

export const ActivityCard = defineComponent({
  name: "ActivityCard",
  props: z.object({
    item: z
      .object({
        time: z.string().optional(),
        name: z.string(),
        kind: z.string().optional(),
        why: z.string().optional(),
        cost: z.number().optional(),
        next: z.number().optional(),
        isNew: z.boolean().optional(),
      })
      .describe("one item of a day: {time, name, kind, why, cost, next, isNew}"),
    day: z.number().describe("the day number, for the Swap message"),
    currency: z.string().optional().describe("3-letter code, e.g. USD, EUR, BDT"),
  }),
  description:
    "One stop on the day's route: time, name, kind, why, cost, travel minutes to the next stop and a Swap button. Use inside @Each over the chosen day's items.",
  component: function ActivityCardView({ props, renderNode }) {
    const item = (props.item ?? {}) as TripItem;
    const day = num(props.day) || 1;
    const kindId = String(item.kind ?? "sight").toLowerCase();
    const kind = kindOf(kindId);
    const cost = num(item.cost);
    const next = num(item.next);
    const name = String(item.name ?? "");
    const isStay = kindId === "stay";
    const trigger = useTriggerAction();
    const streaming = useIsStreaming();
    const style = { "--wf-kind": KIND_HEX[kindId] ?? KIND_HEX.sight } as CSSProperties;
    return (
      <div className={`wf-stop${item.isNew ? " is-new" : ""}${isStay ? " is-stay" : ""}${next > 0 ? " has-leg" : ""}`} style={style}>
        <div className="wf-stop__rail" aria-hidden="true">
          <span className="wf-stop__num" />
        </div>
        <div className="wf-stop__body">
          <article className="wf-stop__card">
            <div className="wf-stop__head">
              <span className="wf-stop__time">{item.time ?? ""}</span>
              <span className="wf-stop__kind">
                {renderNode(el("Icon", { name: kind.icon, size: "sm" }))}
                {isStay ? "Overnight" : kind.label}
              </span>
              {item.isNew ? <span className="wf-stop__new">New</span> : null}
              <span className="wf-stop__cost">{cost > 0 ? money(cost, props.currency) : "Free"}</span>
            </div>
            <h4 className="wf-stop__name">{name}</h4>
            <div className="wf-stop__row">
              {item.why ? <p className="wf-stop__why">{String(item.why)}</p> : <span />}
              {isStay ? null : (
                <button
                  type="button"
                  className="wf-btn wf-btn--sm"
                  disabled={streaming}
                  onClick={() => trigger("Swap", undefined, ask(`Swap ${name} on day ${day} for something else`))}
                >
                  {renderNode(el("Icon", { name: "repeat", size: "sm" }))}
                  Swap
                </button>
              )}
            </div>
          </article>
          {next > 0 ? (
            <div className="wf-leg">
              {renderNode(el("Icon", { name: next > 25 ? "car" : "footprints", size: "sm" }))}
              <span>{next} min</span>
            </div>
          ) : null}
        </div>
      </div>
    ) as ReactNode;
  },
});

// ---------- DayPicker ----------

export const DayPicker = defineComponent({
  name: "DayPicker",
  props: z.object({
    value: reactive(z.string().describe("$dayLabel")),
    labels: z.array(z.string()).describe('["Day 1", "Day 2", ...]'),
  }),
  description:
    "The one day picker: segmented buttons for up to 4 days, a dropdown for more. Place it once, right above the chosen day.",
  component: function DayPickerView({ props, renderNode }) {
    const labels = Array.isArray(props.labels) ? props.labels.map(String) : [];
    return renderNode(
      labels.length > 4
        ? el("Select", { value: props.value, options: labels, label: "Day" })
        : el("SegmentedControl", { value: props.value, options: labels, block: true }),
    );
  },
});

// ---------- BudgetSummary ----------

export const BudgetSummary = defineComponent({
  name: "BudgetSummary",
  props: z.object({
    days: z.array(z.any()).describe("$days"),
    budget: reactive(z.number().describe("$budget")),
    currency: z.string().optional(),
    people: z.number().optional().describe("how many travellers, for the per-person line"),
  }),
  description:
    "The whole Budget section, computed from $days: planned total vs budget with an over/under badge, spend by kind (donut), spend per day (bars) and a budget slider. Never compute these yourself.",
  component: function BudgetSummaryView({ props, renderNode, statementId }) {
    const field = useStateField(statementId || "wayfare-budget", props.budget);
    const startBudget = useRef(0);
    const trigger = useTriggerAction();
    const streaming = useIsStreaming();
    const budget = num(field.value);
    const currency = props.currency;
    const days = (Array.isArray(props.days) ? props.days : []) as TripDay[];
    const items = itemsOf(days);
    const total = items.reduce((s, i) => s + num(i.cost), 0);
    const left = budget - total;
    const over = left < 0;
    const people = Math.max(1, num(props.people) || 1);
    // Every day but the last needs a hotel night; a missing one makes the total look too low.
    const missingNights = days
      .slice(0, -1)
      .map((d, i) => ({ n: num(d.day) || i + 1, has: (Array.isArray(d.items) ? d.items : []).some((it) => it.kind === "stay") }))
      .filter((d) => !d.has)
      .map((d) => d.n);

    const byKind = Object.entries(
      items.reduce<Record<string, number>>((acc, i) => {
        const k = kindOf(i.kind).label;
        acc[k] = (acc[k] ?? 0) + num(i.cost);
        return acc;
      }, {}),
    )
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([key, value]) => ({ key, value }));
    const perDay = days.map((d, i) => ({
      day: `Day ${num(d.day) || i + 1}`,
      Spend: (Array.isArray(d.items) ? d.items : []).reduce((s, it) => s + num(it.cost), 0),
    }));

    // The slider's range must NOT depend on the value being dragged (it used to be 2 x the current
    // budget, so dragging right doubled the maximum every time). Fix it from the budget the trip
    // started with and the planned total.
    if (!startBudget.current && budget > 0) startBudget.current = budget;
    const rawMax = Math.max(startBudget.current * 2, total * 2, budget, 100);
    const step = Math.max(1, Math.pow(10, Math.floor(Math.log10(rawMax)) - 2));
    const sliderMax = Math.ceil(rawMax / step) * step; // a whole number of steps, so the thumb can reach the end
    const unit = (() => {
      const raw = /^[^\d\s]+/.exec(money(0, currency))?.[0] ?? "";
      // The slider puts only $ € £ ¥ ₹ in front of the number; anything else (BDT, ৳...) follows it.
      return /^[$€£¥₹]$/.test(raw) ? raw : raw ? ` ${raw}` : "";
    })();

    const header = (
      <div className="wf-budget__head">
        <div className="wf-budget__figures">
          <span className="wf-label">Planned spend</span>
          <strong className="wf-budget__total">{money(total, currency)}</strong>
          <span className="wf-budget__of">
            of {money(budget, currency)} budget
            {people > 1 ? ` · ${money(total / people, currency)} per person` : ""}
          </span>
        </div>
        <span className={`wf-pill ${over ? "is-over" : "is-ok"}`}>
          {over ? `Over by ${money(-left, currency)}` : `${money(left, currency)} left`}
        </span>
      </div>
    );
    // Nothing to add up yet (the answer is still streaming in): show a quiet placeholder, not "$0".
    if (items.length === 0) {
      return (
        <section className="wf-budget" aria-label="Budget">
          <h3 className="wf-section-title">Budget</h3>
          <span className="wf-label">Adding it up…</span>
        </section>
      ) as ReactNode;
    }
    const maxDay = Math.max(1, ...perDay.map((d) => d.Spend));
    const bars =
      perDay.length > 1 ? (
        <div className="wf-bars" aria-label="Spend per day">
          {perDay.map((d) => (
            <div key={d.day} className="wf-bars__col" title={`${d.day}: ${money(d.Spend, currency)}`}>
              <span className="wf-bars__amt">{money(d.Spend, currency)}</span>
              <span className="wf-bars__bar" style={{ height: `${Math.max(6, (d.Spend / maxDay) * 100)}%` }} />
              <span className="wf-bars__day">{d.day.replace("Day ", "D")}</span>
            </div>
          ))}
        </div>
      ) : null;

    // Spend by kind: one stacked bar with a legend (a full donut is far too big for this card).
    const split =
      total > 0 ? (
        <div className="wf-split" aria-label="Spend by kind">
          <div className="wf-split__bar">
            {byKind.map((k) => (
              <span
                key={k.key}
                className="wf-split__seg"
                style={{ flexGrow: k.value, background: KIND_COLORS[k.key] ?? "#94a3b8" }}
                title={`${k.key}: ${money(k.value, currency)}`}
              />
            ))}
          </div>
          <ul className="wf-split__legend">
            {byKind.map((k) => (
              <li key={k.key}>
                <span className="wf-split__dot" style={{ background: KIND_COLORS[k.key] ?? "#94a3b8" }} />
                <span>{k.key}</span>
                <span className="wf-split__amt">
                  {money(k.value, currency)} · {Math.round((k.value / total) * 100)}%
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null;

    return (
      <section
        className="wf-budget"
        aria-label="Budget"
        // How far the budget slider is filled, for the track's orange fill (see globals.css).
        style={{ "--wf-pct": `${Math.max(0, Math.min(100, (budget / Math.max(1, Math.round(sliderMax))) * 100)).toFixed(1)}%` } as CSSProperties}
      >
        <h3 className="wf-section-title">Budget</h3>
        {header}
        {missingNights.length && !streaming ? (
          <div className="wf-warn" role="status">
            {renderNode(el("Icon", { name: "bed", size: "sm" }))}
            <span>
              No hotel on {missingNights.length === 1 ? "night" : "nights"} {missingNights.join(", ")}, so this total is too low.
            </span>
            <button
              type="button"
              className="wf-btn wf-btn--sm wf-btn--red"
              onClick={() =>
                trigger(
                  "Add the missing hotel nights",
                  undefined,
                  ask(
                    `Add the missing hotel nights: give day${missingNights.length === 1 ? "" : "s"} ${missingNights.join(", ")} one stay item each, priced for one night, and keep everything else the same`,
                  ),
                )
              }
            >
              Add them
            </button>
          </div>
        ) : null}
        {split}
        {bars}
        {renderNode(
          el("Slider", {
            value: props.budget,
            min: 0,
            max: Math.round(sliderMax),
            step,
            label: "Your budget",
            unit,
          }),
        )}
      </section>
    ) as ReactNode;
  },
});

// ---------- Checklist ----------

export const Checklist = defineComponent({
  name: "Checklist",
  props: z.object({
    title: z.string(),
    items: z.array(z.string()),
    checked: reactive(z.array(z.string()).describe("a $variable list of ticked items, default []")),
  }),
  description: "A to-do list where each row ticks on its own, with a done count. Wrap it in a Card.",
  component: function ChecklistView({ props, renderNode, statementId }) {
    const field = useStateField(statementId || `wayfare-checklist-${String(props.title)}`, props.checked);
    const streaming = useIsStreaming();
    const items = Array.isArray(props.items) ? props.items.map(String) : [];
    const checked = Array.isArray(field.value) ? (field.value as unknown[]).map(String) : [];
    const toggle = (item: string) =>
      field.setValue(checked.includes(item) ? checked.filter((c) => c !== item) : [...checked, item]);
    const done = items.filter((i) => checked.includes(i)).length;

    return (
      <div className="wf-checklist">
        <div className="wf-checklist__head">
          <h4 className="wf-section-title wf-section-title--sm">{String(props.title ?? "")}</h4>
          <span className={`wf-pill ${done === items.length && items.length ? "is-ok" : ""}`}>
            {done} / {items.length}
          </span>
        </div>
        <div className="wf-progress" aria-hidden="true">
          <span style={{ width: `${items.length ? (done / items.length) * 100 : 0}%` }} />
        </div>
        <ul className="wf-checklist__list">
          {items.map((item) => {
            const on = checked.includes(item);
            return (
              <li key={item}>
                <button
                  type="button"
                  className={`wf-checklist__row${on ? " is-on" : ""}`}
                  aria-pressed={on}
                  aria-label={item}
                  disabled={streaming}
                  onClick={() => toggle(item)}
                >
                  <span className="wf-check" aria-hidden="true">
                    {on ? (
                      <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M3 8.5 6.5 12 13 4.5" />
                      </svg>
                    ) : null}
                  </span>
                  <span className="wf-checklist__text">{item}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    ) as ReactNode;
  },
});

// ---------- ReplanBar ----------

const REPLANS = [
  { label: "It's raining", icon: "cloud-rain", reason: "it's raining" },
  { label: "I'm tired", icon: "battery-low", reason: "I'm tired" },
  { label: "Running late", icon: "clock", reason: "I'm running late" },
  { label: "Place is closed", icon: "circle-x", reason: "a place is closed" },
];

export const ReplanBar = defineComponent({
  name: "ReplanBar",
  props: z.object({ day: z.number().describe("the chosen day number") }),
  description: "One-tap buttons that ask you to replan the chosen day for real-life changes.",
  component: function ReplanBarView({ props, renderNode }) {
    const day = num(props.day) || 1;
    const trigger = useTriggerAction();
    const streaming = useIsStreaming();
    return (
      <section className="wf-replan" aria-label={`Replan day ${day}`}>
        <div className="wf-replan__head">
          <span className="wf-sticker wf-sticker--red">Day {day}</span>
          <div>
            <h3 className="wf-section-title">Plans changed?</h3>
            <span>One tap rebuilds the rest of the day. Nothing else moves.</span>
          </div>
        </div>
        <div className="wf-replan__btns">
          {REPLANS.map((r) => (
            <button
              key={r.label}
              type="button"
              className="wf-btn"
              disabled={streaming}
              onClick={() => trigger(r.label, undefined, ask(`Replan day ${day}: ${r.reason}`))}
            >
              {renderNode(el("Icon", { name: r.icon, size: "sm" }))}
              <span>{r.label}</span>
            </button>
          ))}
        </div>
      </section>
    ) as ReactNode;
  },
});

// ---------- TripHero ----------

const SCENES = ["beach", "city", "mountains", "desert", "forest", "snow"] as const;
export type Scene = (typeof SCENES)[number];

/** Sky gradient (top, bottom) and accent per scene. */
export const SCENE_COLORS: Record<Scene, [string, string, string]> = {
  beach: ["#0b7a8a", "#38bdf8", "#fcd34d"],
  city: ["#312e81", "#9333ea", "#f9a8d4"],
  mountains: ["#064e3b", "#0d9488", "#a7f3d0"],
  desert: ["#9a3412", "#f97316", "#fde68a"],
  forest: ["#14532d", "#16a34a", "#d9f99d"],
  snow: ["#1e3a8a", "#3b82f6", "#e0f2fe"],
};

function sceneOf(scene: unknown, place: string): Scene {
  const s = String(scene ?? "").toLowerCase() as Scene;
  if (SCENES.includes(s)) return s;
  let h = 0;
  for (const c of place) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return SCENES[h % SCENES.length];
}

/** Simple landscape art per scene, drawn in translucent white/black over the gradient. */
export function SceneArt({ scene }: { scene: Scene }) {
  const sun = <circle cx="500" cy="62" r="38" fill="var(--wf-hero-c)" opacity="0.85" />;
  const art: Record<Scene, ReactNode> = {
    beach: (
      <>
        {sun}
        <path d="M0 150 Q75 135 150 150 T300 150 T450 150 T600 150 V220 H0Z" fill="#fff" opacity="0.18" />
        <path d="M0 172 Q75 158 150 172 T300 172 T450 172 T600 172 V220 H0Z" fill="#fff" opacity="0.22" />
        <path d="M0 196 Q100 186 200 196 T400 196 T600 196 V220 H0Z" fill="#fde68a" opacity="0.55" />
      </>
    ),
    city: (
      <>
        {sun}
        <path
          d="M0 220 V170 H40 V140 H70 V175 H100 V120 H130 V100 H150 V160 H190 V135 H230 V180 H260 V110 H300 V150 H330 V90 H350 V70 H370 V150 H410 V130 H450 V175 H490 V125 H530 V160 H570 V140 H600 V220Z"
          fill="#000"
          opacity="0.22"
        />
      </>
    ),
    mountains: (
      <>
        {sun}
        <path d="M0 220 L110 110 L190 170 L300 80 L420 175 L500 125 L600 190 V220Z" fill="#fff" opacity="0.16" />
        <path d="M0 220 L140 150 L240 200 L360 140 L470 205 L600 160 V220Z" fill="#000" opacity="0.18" />
      </>
    ),
    desert: (
      <>
        {sun}
        <path d="M0 175 Q150 120 300 170 T600 150 V220 H0Z" fill="#fff" opacity="0.18" />
        <path d="M0 200 Q200 160 380 195 T600 185 V220 H0Z" fill="#000" opacity="0.15" />
      </>
    ),
    forest: (
      <>
        {sun}
        {[30, 90, 150, 230, 300, 370, 450, 520, 580].map((x, i) => (
          <path key={x} d={`M${x} ${150 + (i % 3) * 12} l26 60 h-52z`} fill="#000" opacity="0.2" />
        ))}
        <path d="M0 205 H600 V220 H0Z" fill="#000" opacity="0.2" />
      </>
    ),
    snow: (
      <>
        {sun}
        <path d="M0 220 L130 100 L220 180 L330 70 L450 170 L520 120 L600 180 V220Z" fill="#fff" opacity="0.28" />
        <path d="M300 98 L330 70 L360 98 L345 92 L330 102 L315 92Z" fill="#fff" opacity="0.9" />
      </>
    ),
  };
  return (
    <svg className="wf-hero__art" viewBox="0 0 600 220" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      {art[scene]}
    </svg>
  );
}

export const TripHero = defineComponent({
  name: "TripHero",
  props: z.object({
    place: z.string().describe("destination, e.g. Bali"),
    subtitle: z.string().optional().describe('e.g. "4 days for two"'),
    tags: z.array(z.string()).optional().describe('short facts: ["4 days", "Couple", "Balanced", "Food + beaches"]'),
    note: z.string().optional().describe("one short line about the plan, no money"),
    scene: z.string().optional().describe("beach | city | mountains | desert | forest | snow"),
  }),
  description:
    "The trip's header, drawn as a boarding pass: destination, subtitle, fact chips and one line about the plan, with landscape art for the scene.",
  component: function TripHeroView({ props }) {
    const place = String(props.place ?? "");
    const streaming = useIsStreaming();
    // While the answer streams, the scene argument may not have arrived yet. Picking a fallback
    // scene now would flash the wrong landscape (e.g. a forest for a beach), so stay neutral.
    const waitingForScene = streaming && !props.scene;
    const scene = sceneOf(props.scene, place);
    const [a, b, c] = waitingForScene ? (["#e6d9c2", "#f4ead8", "#fff4e2"] as [string, string, string]) : SCENE_COLORS[scene];
    const tags = Array.isArray(props.tags) ? props.tags.map(String).filter(Boolean) : [];
    const subtitle = props.subtitle ? String(props.subtitle) : "";
    const days = /(\d+)\s*(?:day|night)/i.exec(`${subtitle} ${tags.join(" ")}`)?.[1] ?? (/weekend/i.test(subtitle) ? "2" : null);
    const code = place.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase() || "WAY";
    const style = { "--wf-hero-a": a, "--wf-hero-b": b, "--wf-hero-c": c } as CSSProperties;
    return (
      <div className="wf-pass-wrap">
        <article className="wf-pass" style={style}>
          <div className="wf-pass__main">
            <div className="wf-pass__top">
              <span>Boarding pass</span>
              <span>Wayfare · {code}</span>
            </div>
            <span className="wf-label">Destination</span>
            <h2 className="wf-pass__title">{place}</h2>
            {subtitle ? <p className="wf-pass__sub">{subtitle}</p> : null}
            {tags.length ? (
              <ul className="wf-pass__tags">
                {tags.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            ) : null}
          </div>
          <div className="wf-pass__stub">
            <div className="wf-pass__art">
              {waitingForScene ? null : <SceneArt scene={scene} />}
            </div>
            {days ? (
              <div className="wf-pass__days">
                <strong>{days}</strong>
                <span>{days === "1" ? "day" : "days"}</span>
              </div>
            ) : null}
          </div>
        </article>
        {props.note ? <p className="wf-pass__note">{String(props.note)}</p> : null}
      </div>
    ) as ReactNode;
  },
});

// ---------- DayHeader ----------

export const DayHeader = defineComponent({
  name: "DayHeader",
  props: z.object({
    day: z.any().describe("current (the chosen day object)"),
    dayNum: z.number(),
    currency: z.string().optional(),
  }),
  description: "Heading of the chosen day: number, title, area, stops, time span and the day's spend.",
  component: function DayHeaderView({ props, renderNode }) {
    const d = (props.day ?? {}) as TripDay;
    const items = Array.isArray(d.items) ? d.items : [];
    const spend = items.reduce((s, i) => s + num(i.cost), 0);
    const stops = items.filter((i) => i.kind !== "stay").length;
    const times = items.map((i) => String(i.time ?? "")).filter((t) => /^\d{1,2}:\d{2}/.test(t));
    const span = times.length > 1 ? `${times[0]}–${times[times.length - 1]}` : null;
    const meta = [
      d.area ? String(d.area) : null,
      stops ? `${stops} stops` : null,
      span,
      items.length ? money(spend, props.currency) : null,
    ].filter(Boolean) as string[];
    return (
      <div className="wf-dayhead">
        <span className="wf-sticker wf-sticker--yellow wf-dayhead__num">
          <small>Day</small>
          {num(props.dayNum) || num(d.day) || 1}
        </span>
        <div className="wf-dayhead__text">
          <h3 className="wf-dayhead__title">{String(d.title ?? "")}</h3>
          {meta.length ? (
            <div className="wf-dayhead__meta">
              {meta.map((m, i) => (
                <span key={i} className="wf-dayhead__fact">
                  {m}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    ) as ReactNode;
  },
});

export const tripComponents = [TripHero, DayPicker, DayHeader, ActivityCard, ReplanBar, BudgetSummary, Checklist];

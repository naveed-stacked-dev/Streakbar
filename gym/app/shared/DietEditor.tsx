"use client";
import { useEffect, useRef, useState } from "react";
import {
  Apple,
  CheckCircle2,
  ChefHat,
  ChevronDown,
  Copy,
  Flame,
  Info,
  Moon,
  Plus,
  Search,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Target,
  Trash2,
  UtensilsCrossed,
  AlertCircle,
  HelpCircle,
  Edit3,
  Layers,
} from "lucide-react";
import { api } from "./api";
import { Field } from "./UI";

export const days = [
  "Every day",
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const orderedDays = [days[0], ...days.slice(2), days[1]];
const macros = ["kcal", "protein", "carbs", "fat"] as const;
type Macro = (typeof macros)[number];

export type Meal = {
  name: string;
  portion: string;
  quantity?: number;
  unit?: string;
  foodId?: number;
  portions?: Record<string, number>;
  customReference?: Partial<Record<Macro, number>>;
  gramsPerUnit?: number;
  reference?: Record<Macro, number>;
  mode?: "estimated" | "manual" | "unknown";
  day?: string;
  food?: string;
  instructions?: string;
  estimated?: boolean;
} & Partial<Record<Macro, number>>;

export type DietContent = {
  name: string;
  meals: Meal[];
  notes: string;
  goal?: string;
  dietType?: string;
  preferences?: string;
  targets?: string;
  dailyTargets?: Partial<Record<Macro, number>>;
};

const labels: Record<Macro, string> = {
  kcal: "Calories",
  protein: "Protein",
  carbs: "Carbs",
  fat: "Fat",
};
const shortLabels: Record<Macro, string> = {
  kcal: "kcal",
  protein: "P",
  carbs: "C",
  fat: "F",
};
const macroColors: Record<Macro, string> = {
  kcal: "#fd5200",
  protein: "#1a3de8",
  carbs: "#b87a3d",
  fat: "#e8a86b",
};
const units = ["g", "kg", "ml", "L", "cup", "piece", "tbsp", "tsp", "serving"];
const mealNames = [
  "Breakfast",
  "Mid-morning Snack",
  "Lunch",
  "Evening Snack",
  "Dinner",
];
const cleared = {
  kcal: undefined,
  protein: undefined,
  carbs: undefined,
  fat: undefined,
};

function round1(n: number) {
  return Math.round(n * 10) / 10;
}

function sumMacros(rows: Meal[]) {
  const out: Partial<Record<Macro, number>> = {};
  for (const k of macros) {
    const known = rows.filter((r) => r[k] != null);
    if (known.length) {
      out[k] = round1(known.reduce((a, r) => a + (r[k] || 0), 0));
    }
  }
  return out;
}

function totals(rows: Meal[]) {
  return macros
    .filter((k) => rows.some((r) => r[k] != null))
    .map(
      (k) =>
        k +
        " " +
        round1(rows.reduce((n, r) => n + (r[k] || 0), 0)) +
        (k === "kcal" ? "" : " g"),
    )
    .join(" · ");
}

function getMealIcon(name: string) {
  const n = name.toLowerCase();
  if (n.includes("breakfast")) return Sunrise;
  if (n.includes("mid-morning") || n.includes("morning")) return Apple;
  if (n.includes("lunch")) return Sun;
  if (n.includes("evening") || n.includes("snack")) return Sunset;
  if (n.includes("dinner")) return Moon;
  return ChefHat;
}

function dayShort(d: string) {
  return d === "Every day" ? "All" : d.slice(0, 3);
}

function macroEnergySplit(vals: Partial<Record<Macro, number>>) {
  const p = (vals.protein || 0) * 4;
  const c = (vals.carbs || 0) * 4;
  const f = (vals.fat || 0) * 9;
  const total = p + c + f;
  if (total <= 0) return { p: 0, c: 0, f: 0, hasData: false };
  return {
    p: Math.round((p / total) * 100),
    c: Math.round((c / total) * 100),
    f: Math.max(0, 100 - Math.round((p / total) * 100) - Math.round((c / total) * 100)),
    hasData: true,
  };
}

export function MacroSplitBar({
  values,
  compact = false,
  dark = false,
}: {
  values: Partial<Record<Macro, number>>;
  compact?: boolean;
  dark?: boolean;
}) {
  const split = macroEnergySplit(values);
  if (!split.hasData) {
    return (
      <div className={"macro-split-empty " + (dark ? "is-dark" : "")}>
        <span />
      </div>
    );
  }
  return (
    <div className={"macro-split " + (compact ? "is-compact " : "") + (dark ? "is-dark" : "")}>
      <div className="macro-split-track" aria-hidden="true">
        {split.p > 0 && (
          <i style={{ width: split.p + "%", background: macroColors.protein }} />
        )}
        {split.c > 0 && (
          <i style={{ width: split.c + "%", background: macroColors.carbs }} />
        )}
        {split.f > 0 && (
          <i style={{ width: split.f + "%", background: macroColors.fat }} />
        )}
      </div>
      {!compact && (
        <div className="macro-split-legend">
          <span>
            <b style={{ background: macroColors.protein }} />
            Protein {split.p}%
          </span>
          <span>
            <b style={{ background: macroColors.carbs }} />
            Carbs {split.c}%
          </span>
          <span>
            <b style={{ background: macroColors.fat }} />
            Fat {split.f}%
          </span>
        </div>
      )}
    </div>
  );
}

function CalorieRing({
  current,
  target,
  protein,
  carbs,
  fat,
}: {
  current?: number;
  target?: number;
  protein?: number;
  carbs?: number;
  fat?: number;
}) {
  const size = 148;
  const stroke = 12;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct =
    target && target > 0 && current != null
      ? Math.min(current / target, 1)
      : current != null && current > 0
        ? 1
        : 0;
  const split = macroEnergySplit({ protein, carbs, fat });
  const segments =
    !target && split.hasData
      ? [
          { val: split.p, color: macroColors.protein },
          { val: split.c, color: macroColors.carbs },
          { val: split.f, color: macroColors.fat },
        ]
      : null;

  let offsetAcc = 0;

  return (
    <svg
      className="calorie-ring"
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      aria-hidden="true"
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="rgba(255,255,255,0.12)"
        strokeWidth={stroke}
      />
      {segments ? (
        segments.map((seg, i) => {
          const segLen = (seg.val / 100) * c;
          const dashOffset = -offsetAcc;
          offsetAcc += segLen;
          if (segLen <= 0) return null;
          return (
            <circle
              key={i}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={seg.color}
              strokeWidth={stroke}
              strokeDasharray={`${Math.max(segLen - 2, 0)} ${c}`}
              strokeDashoffset={dashOffset}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
              style={{ transition: "stroke-dasharray 0.35s ease, stroke-dashoffset 0.35s ease" }}
            />
          );
        })
      ) : (
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={
            target && current != null && current > target
              ? "#ff8450"
              : "#fd5200"
          }
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: "stroke-dashoffset 0.35s cubic-bezier(0.2, 0.8, 0.2, 1)" }}
        />
      )}
    </svg>
  );
}

export function DietSummary({
  plan,
  day,
}: {
  plan: DietContent;
  quantity?: number;
  unit?: string;
  gramsPerUnit?: number;
  reference?: Record<Macro, number>;
  mode?: "estimated" | "manual" | "unknown";
  day?: string;
}) {
  const rows = plan.meals.filter(
    (m) => !day || !m.day || m.day === "Every day" || m.day === day,
  );
  const meta = [plan.dietType, plan.goal, plan.targets].filter(Boolean);
  return (
    <div className="diet-summary-view">
      {(meta.length > 0 || plan.preferences) && (
        <div className="diet-summary-meta">
          {meta.map((item) => (
            <span className="diet-badge" key={item}>
              {item}
            </span>
          ))}
          {plan.preferences && (
            <span className="diet-pref-note">Prefs: {plan.preferences}</span>
          )}
        </div>
      )}
      {(day
        ? [day]
        : Array.from(new Set(rows.map((m) => m.day || "Every day")))
      ).map((d) => {
        const foods = rows.filter(
          (m) => !m.day || m.day === "Every day" || m.day === d,
        );
        const daySum = sumMacros(foods);
        return (
          <section key={d} className="diet-summary-day">
            <div className="diet-summary-day-head">
              <h3>{d}</h3>
              {foods.some((m) => macros.some((k) => m[k] != null)) && (
                <span className="diet-day-total-chip">
                  {daySum.kcal != null ? `${daySum.kcal} kcal` : "Totals recorded"}
                </span>
              )}
            </div>
            <div className="diet-summary-meals">
              {Array.from(new Set(foods.map((m) => m.name))).map((name) => {
                const group = foods.filter((m) => m.name === name);
                const Icon = getMealIcon(name);
                return (
                  <div className="diet-summary-meal" key={name}>
                    <div className="diet-summary-meal-head">
                      <span className="diet-summary-meal-icon">
                        <Icon size={14} />
                      </span>
                      <b>{name}</b>
                      {group.some((m) => macros.some((k) => m[k] != null)) && (
                        <small className="diet-tabular">
                          {totals(group)}
                        </small>
                      )}
                    </div>
                    <ul className="diet-summary-food-list">
                      {group.map((m, i) => (
                        <li key={i}>
                          <div className="diet-summary-food-main">
                            <span className="diet-food-name">
                              {m.food || m.name}
                            </span>
                            <span className="diet-food-portion">
                              {m.portion}
                            </span>
                          </div>
                          {(macros.some((k) => m[k] != null) ||
                            m.mode === "unknown" ||
                            m.instructions) && (
                            <small className="diet-summary-food-sub">
                              {macros.some((k) => m[k] != null) && (
                                <span
                                  className={
                                    "diet-source-dot " +
                                    (m.estimated ? "is-est" : "is-man")
                                  }
                                >
                                  {customized(m) ? "Customized" : m.estimated ? "Est." : "Manual"} ·{" "}
                                  {totals([m])}
                                </span>
                              )}
                              {m.mode === "unknown" && (
                                <span className="diet-source-dot is-unk">
                                  Nutrition unknown
                                </span>
                              )}
                              {m.instructions && <span>{m.instructions}</span>}
                            </small>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
            {foods.some((m) => macros.some((k) => m[k] != null)) && (
              <p className="diet-recorded-foot diet-tabular">
                Recorded daily total · {totals(foods)}
              </p>
            )}
          </section>
        );
      })}
      {!rows.length && (
        <p className="diet-empty-inline">No meals scheduled for this day.</p>
      )}
      {plan.notes && (
        <div className="diet-summary-notes">
          <Info size={14} />
          <p>{plan.notes}</p>
        </div>
      )}
    </div>
  );
}

type Food = { portions?: Record<string, number>; id: number; name: string; reference: Record<Macro, number> };
const cache = new Map<string, Food[]>();

function unitWeight(row: Meal) {
  if (row.unit === "g") return 1;
  if (row.unit === "kg") return 1000;
  return row.portions?.[row.unit || ""] ?? row.gramsPerUnit;
}

function calculate(row: Meal): Meal {
  const grams = unitWeight(row);
  const result = { ...row, portion: [row.quantity, row.unit].join(" ").trim() };
  if (row.mode === "estimated") {
    result.gramsPerUnit = grams;
    Object.assign(result, cleared);
    if (grams && row.quantity && row.reference)
      for (const k of macros)
        result[k] =
          Math.round(((row.customReference?.[k] ?? row.reference[k]) * row.quantity * grams) / 10) / 10;
  }
  return result;
}

function customized(row: Meal) { return Object.keys(row.customReference || {}).length > 0; }

function issue(row: Meal) {
  if (!row.name.trim()) return "Enter a meal name.";
  if (!row.food?.trim()) return "Enter a food name.";
  if (!row.quantity || row.quantity <= 0 || !units.includes(row.unit || ""))
    return "Enter a positive quantity and choose a unit.";
  if (!row.mode)
    return "Select a suggestion or choose manual or unknown nutrition.";
  if (row.mode === "estimated" && row.kcal == null)
    return "Enter the measured gram weight of one unit.";
  if (
    row.mode !== "unknown" &&
    macros.some(
      (k) =>
        row[k] == null ||
        !Number.isFinite(row[k]) ||
        row[k]! < 0 ||
        row[k]! > 100000,
    )
  )
    return "Enter valid nutrition values for this portion.";
  return "";
}

function FoodRow({
  row,
  change,
  remove,
  index,
}: {
  row: Meal;
  change: (v: Meal) => void;
  remove: () => void;
  index: number;
}) {
  const [choices, setChoices] = useState<Food[]>([]),
    [resultQuery, setResultQuery] = useState(""),
    [status, setStatus] = useState("");
  const query = (row.food || "").trim().toLowerCase();

  useEffect(() => {
    setChoices([]);
    setStatus("");
    if (query.length < 2 || row.mode) return;
    const cached = cache.get(query);
    if (cached) {
      setResultQuery(query);
      setChoices(cached);
      setStatus(cached.length ? "" : "No matching foods.");
      return;
    }
    const controller = new AbortController();
    setStatus("Searching foods…");
    const timer = setTimeout(async () => {
      try {
        const found = await api<Food[]>(
          "/templates/nutrition?q=" + encodeURIComponent(query),
          "GET",
          undefined,
          controller.signal,
        );
        if (controller.signal.aborted) return;
        if (cache.size >= 200) cache.delete(cache.keys().next().value!);
        cache.set(query, found);
        setResultQuery(query);
        setChoices(found);
        setStatus(found.length ? "" : "No matching foods.");
      } catch (e) {
        if (!controller.signal.aborted) setStatus((e as Error).message);
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, row.mode]);

  const update = (v: Partial<Meal>) => change(calculate({ ...row, ...v }));
  const rowIssue = issue(row);
  const modeMeta =
    row.mode === "estimated"
      ? { label: customized(row) ? "Customized" : "USDA Estimate", cls: "is-est", Icon: Sparkles }
      : row.mode === "manual"
        ? { label: "Manual", cls: "is-man", Icon: Edit3 }
        : row.mode === "unknown"
          ? { label: "Unknown", cls: "is-unk", Icon: HelpCircle }
          : null;

  return (
    <div className={"diet-food " + (rowIssue ? "has-issue" : "is-ready")}>
      <div className="diet-food-head">
        <span className="diet-food-index">{String(index + 1).padStart(2, "0")}</span>
        <div className="diet-food-status-wrap">
          {modeMeta ? (
            <span className={"diet-mode-chip " + modeMeta.cls}>
              <modeMeta.Icon size={12} />
              {modeMeta.label}
            </span>
          ) : (
            <span className="diet-mode-chip is-pending">Needs nutrition</span>
          )}
        </div>
        <button
          type="button"
          className="diet-remove-food"
          onClick={remove}
          title="Remove food"
        >
          <Trash2 size={14} />
          <span>Remove food</span>
        </button>
      </div>

      <div className="diet-food-grid">
        <div className="diet-food-search-col">
          <label className="diet-field-label">
            <span>Food</span>
            <div className="diet-input-icon-wrap">
              <Search size={15} className="diet-input-icon" aria-hidden="true" />
              <input
                required
                maxLength={160}
                value={row.food || ""}
                placeholder="Search foods, e.g. cooked rice, oats, eggs…"
                onChange={(e) =>
                  update({
                    ...cleared,
                    food: e.target.value,
                    mode: undefined,
                    reference: undefined,
                    foodId: undefined,
                    portions: undefined,
                    gramsPerUnit: undefined,
                    customReference: undefined,
                    estimated: false,
                  })
                }
              />
            </div>
          </label>
          {status && (
            <small
              role="status"
              className={
                "diet-search-status " +
                (status.includes("Searching") ? "is-loading" : "is-warn")
              }
            >
              {status}
            </small>
          )}
          {!row.mode && resultQuery === query && choices.length > 0 && (
            <div className="food-options" aria-label="Matching foods">
              <div className="food-options-head" aria-hidden="true">
                <span>Matching foods</span>
                <span>Per 100g</span>
              </div>
              {choices.map((f) => (
                <button
                  type="button"
                  key={f.id}
                  aria-label={f.name}
                  className="food-option-btn"
                  onClick={() =>
                    update({
                      food: f.name,
                      reference: f.reference,
                      foodId: f.id,
                      portions: f.portions,
                      gramsPerUnit: undefined,
                      customReference: undefined,
                      mode: "estimated",
                      estimated: true,
                    })
                  }
                >
                  <span className="food-option-name">{f.name}</span>
                  <span className="food-option-macros diet-tabular" aria-hidden="true">
                    <em>{Math.round(f.reference.kcal)} kcal</em>
                    <span>P {round1(f.reference.protein)}g</span>
                    <span>C {round1(f.reference.carbs)}g</span>
                    <span>F {round1(f.reference.fat)}g</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="diet-qty-unit-row">
          <label className="diet-field-label">
            <span>Quantity</span>
            <input
              type="number"
              required
              min="0.000001"
              step="any"
              className="diet-tabular"
              value={row.quantity ?? ""}
              onChange={(e) =>
                update({
                  quantity: e.target.value ? Number(e.target.value) : undefined,
                })
              }
            />
          </label>
          <label className="diet-field-label">
            <span>Unit</span>
            <div className="diet-select-wrap">
              <select
                aria-label="Unit"
                value={row.unit}
                onChange={(e) =>
                  update({ unit: e.target.value, gramsPerUnit: undefined })
                }
              >
                {units.map((u) => (
                  <option key={u}>{u}</option>
                ))}
              </select>
              <ChevronDown size={14} className="diet-select-chevron" aria-hidden="true" />
            </div>
          </label>
        </div>
      </div>

      {row.mode === "estimated" && !["g", "kg"].includes(row.unit!) && !row.portions?.[row.unit!] && (
        <div className="diet-unit-convert-box">
          <label className="diet-field-label">
            <span>Measured grams per {row.unit}</span>
            <input
              type="number"
              required
              min="0.000001"
              step="any"
              placeholder="e.g. 240 for 1 cup / 1.03 for ml"
              className="diet-tabular"
              value={row.gramsPerUnit ?? ""}
              onChange={(e) =>
                update({ gramsPerUnit: Number(e.target.value) || undefined })
              }
            />
          </label>
        </div>
      )}

      {row.mode === "estimated" && row.kcal != null && (
        <div className="diet-macro-pill-bar diet-tabular">
          <span className="diet-macro-pill-label">{customized(row) ? "Customized" : "Estimated"} &middot; {round1(row.quantity! * unitWeight(row)!)} g</span>
          {macros.map(k => (
            <label className={"diet-macro-pill is-" + k} key={k}>
              {labels[k]}
              <input aria-label={labels[k] + " per portion"} type="number" min="0" max="100000" step="any"
                style={{width:"6em"}} value={row[k] ?? ""}
                onFocus={e => e.target.select()}
                onChange={e => {
                  const customReference = {...row.customReference};
                  if (e.target.value === "") delete customReference[k];
                  else customReference[k] = Number(e.target.value) * 100 / (row.quantity! * unitWeight(row)!);
                  update({customReference});
                }} />
            </label>
          ))}
          {customized(row) && <button type="button" onClick={()=>update({customReference:undefined})}>Reset to USDA</button>}
        </div>
      )}

      {row.mode !== "estimated" && (
        <div className="diet-nutrition-source">
          <label className="diet-field-label">
            <span>Nutrition</span>
            <div className="diet-select-wrap">
              <select
                aria-label="Nutrition"
                value={row.mode || ""}
                onChange={(e) =>
                  update({
                    ...cleared,
                    mode: (e.target.value as Meal["mode"]) || undefined,
                  })
                }
              >
                <option value="">Choose a suggested food</option>
                <option value="manual">Enter nutrition manually</option>
                <option value="unknown">Save as unknown</option>
              </select>
              <ChevronDown size={14} className="diet-select-chevron" aria-hidden="true" />
            </div>
          </label>
        </div>
      )}

      {row.mode === "manual" && (
        <div className="diet-manual-grid">
          {macros.map((k) => (
            <label key={k} className="diet-field-label">
              <span>
                <i
                  className="diet-macro-dot"
                  style={{ background: macroColors[k] }}
                />
                {labels[k]} per portion ({k === "kcal" ? "kcal" : "g"})
              </span>
              <input
                type="number"
                min="0"
                max="100000"
                step="any"
                required
                placeholder="0"
                className="diet-tabular"
                value={row[k] ?? ""}
                onChange={(e) =>
                  update({
                    [k]:
                      e.target.value === ""
                        ? undefined
                        : Number(e.target.value),
                  })
                }
              />
            </label>
          ))}
        </div>
      )}

      {rowIssue && (
        <div className="diet-row-issue">
          <AlertCircle size={13} aria-hidden="true" />
          <small>{rowIssue}</small>
        </div>
      )}
    </div>
  );
}

type Group = {
  id: string;
  day: string;
  name: string;
  foods: { id: string; row: Meal }[];
};
const uid = () => crypto.randomUUID();
const freshFood = (name: string, day: string) => ({
  id: uid(),
  row: {
    name,
    day,
    food: "",
    quantity: 100,
    unit: "g",
    portion: "100 g",
  } as Meal,
});

function loadGroups(rows: Meal[] = []): Group[] {
  const groups: Group[] = [];
  for (const row of rows) {
    const day = row.day || days[0],
      name = row.name;
    let group = groups.find((g) => g.day === day && g.name === name);
    if (!group) {
      group = { id: uid(), day, name, foods: [] };
      groups.push(group);
    }
    const parsed = row.portion.match(
      /^([\d.]+)\s*(g|kg|ml|servings?|pieces?)$/i,
    );
    group.foods.push({
      id: uid(),
      row: {
        ...row,
        food: row.food || name,
        quantity: row.quantity ?? (parsed ? Number(parsed[1]) : undefined),
        unit:
          row.unit || parsed?.[2].toLowerCase().replace(/s$/, "") || "serving",
        mode:
          row.mode ||
          (macros.every((k) => row[k] != null) ? "manual" : undefined),
      },
    });
  }
  return groups.length
    ? groups
    : [
        {
          id: uid(),
          name: "Breakfast",
          day: days[0],
          foods: [freshFood("Breakfast", days[0])],
        },
      ];
}

export function dailyText(rows: Meal[]) {
  if (!rows.length) return "No meals";
  const result = totals(rows);
  return [
    result,
    rows.some((r) => macros.some((k) => r[k] == null))
      ? "Includes unknown nutrition"
      : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

export function PlanStats({ plan }: { plan: DietContent }) {
  const day = new Date().toLocaleDateString("en-US", { weekday: "long" });
  const todayRows = plan.meals.filter(
    (m) => !m.day || m.day === days[0] || m.day === day,
  );
  const sums = sumMacros(todayRows);
  const mealCount = new Set(
    plan.meals.map((m) => (m.day || days[0]) + m.name),
  ).size;
  const activeDays = new Set(plan.meals.map((m) => m.day || days[0]));
  const coversAll = activeDays.has(days[0]);
  const hasUnknown = todayRows.some((r) => macros.some((k) => r[k] == null));

  return (
    <div className="plan-stats">
      <div className="plan-stats-tags">
        {plan.goal && <span className="diet-badge is-goal">{plan.goal}</span>}
        {plan.dietType && (
          <span className="diet-badge is-type">{plan.dietType}</span>
        )}
        <span className="plan-meal-count">
          <UtensilsCrossed size={12} />
          {mealCount} {mealCount === 1 ? "meal" : "meals"}
        </span>
      </div>

      <div className="plan-kpi-grid diet-tabular">
        {macros.map((k) => (
          <div className={"plan-kpi is-" + k} key={k}>
            <small>{labels[k]}</small>
            <strong>
              {sums[k] != null ? sums[k] : "—"}
              <span>{k === "kcal" ? " kcal" : " g"}</span>
            </strong>
          </div>
        ))}
      </div>

      <MacroSplitBar values={sums} compact />

      <div className="plan-stats-foot">
        <div className="plan-day-dots" aria-label="Scheduled days">
          {days.slice(2).concat(days[1]).map((d) => {
            const on = coversAll || activeDays.has(d);
            return (
              <span
                key={d}
                title={d}
                className={"plan-day-dot " + (on ? "is-on" : "")}
              >
                {d[0]}
              </span>
            );
          })}
        </div>
        <small className="plan-today-label">
          Today{hasUnknown ? " · partial" : ""}
        </small>
      </div>
    </div>
  );
}

const dietTypeOptions = [
  "Vegetarian",
  "Non-vegetarian",
  "Eggetarian",
  "Vegan",
  "Custom",
];
const goalOptions = ["Muscle Gain", "Fat Loss", "Maintenance", "Custom"];

export function DietFields({ plan }: { plan?: Partial<DietContent> }) {
  const [groups, set] = useState(() => loadGroups(plan?.meals)),
    [day, setDay] = useState(groups[0].day),
    [dest, setDest] = useState("Monday"),
    [targets, setTargets] = useState<Partial<Record<Macro, number>>>(
      plan?.dailyTargets || {},
    ),
    [dietTypeVal, setDietTypeVal] = useState(
      plan?.dietType || dietTypeOptions[0],
    ),
    [goalVal, setGoalVal] = useState(plan?.goal || goalOptions[0]);
  const builder = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const form = builder.current?.closest("form");
    let dirty = false;
    const markChanged = () => {
      dirty = true;
    };
    const protectReload = (event: BeforeUnloadEvent) => {
      if (dirty) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    const protectNavigation = (event: MouseEvent) => {
      if (
        dirty &&
        event.target instanceof Element &&
        event.target.closest(".navitem") &&
        !window.confirm("Discard unsaved changes to this diet plan?")
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    form?.addEventListener("input", markChanged);
    const trackAction = (event: MouseEvent) => {
      if (
        event.target instanceof Element &&
        event.target.closest(".diet-builder button")
      )
        markChanged();
    };
    form?.addEventListener("click", trackAction);
    window.addEventListener("beforeunload", protectReload);
    document.addEventListener("click", protectNavigation, true);
    return () => {
      form?.removeEventListener("input", markChanged);
      form?.removeEventListener("click", trackAction);
      window.removeEventListener("beforeunload", protectReload);
      document.removeEventListener("click", protectNavigation, true);
    };
  }, []);

  const rows = groups.flatMap((g) =>
    g.foods.map((f) => ({ ...f.row, day: g.day, name: g.name })),
  );
  const sourceMeals = groups.filter((g) => g.day === day);
  const destinationMeals = groups.filter((g) => g.day === dest);
  const copiedFoodCount =
    rows.filter((r) => r.day !== dest).length +
    sourceMeals.reduce((count, meal) => count + meal.foods.length, 0);
  const today = rows.filter((r) => r.day === day || r.day === days[0]);
  const todayTotals = sumMacros(today);
  const hasAnyTarget = macros.some((k) => !!targets[k]);
  const hasUnknownToday = today.some((r) => macros.some((k) => r[k] == null));
  const readyFoodCount = rows.filter((r) => !issue(r)).length;

  const error = !groups.length
    ? "Add a meal."
    : groups
        .flatMap((g) =>
          !g.foods.length
            ? [g.day + " · Add food to " + g.name]
            : g.foods.map((f) =>
                issue({ ...f.row, name: g.name })
                  ? g.day +
                    " · " +
                    g.name +
                    " · " +
                    issue({ ...f.row, name: g.name })
                  : "",
              ),
        )
        .find(Boolean);

  const change = (id: string, v: Partial<Group>) =>
    set((all) => all.map((g) => (g.id === id ? { ...g, ...v } : g)));

  const dietChoices = Array.from(
    new Set([...dietTypeOptions, ...(plan?.dietType ? [plan.dietType] : [])]),
  );
  const goalChoices = Array.from(
    new Set([...goalOptions, ...(plan?.goal ? [plan.goal] : [])]),
  );

  const targetSummaryText = macros
    .filter((k) => !!targets[k])
    .map((k) => `${targets[k]}${k === "kcal" ? " kcal" : "g " + shortLabels[k]}`)
    .join(" · ");

  const kcalDelta =
    targets.kcal && todayTotals.kcal != null
      ? round1(todayTotals.kcal - targets.kcal)
      : null;

  return (
    <div ref={builder} className="diet-builder">
      {/* STEP 01: PLAN DETAILS */}
      <section className="diet-section-card">
        <div className="diet-section-head">
          <span className="diet-step-badge">01</span>
          <div>
            <h3>Plan details</h3>
            <p className="diet-section-sub">
              Define the nutrition style, training goal, and dietary preferences.
            </p>
          </div>
        </div>

        <div className="diet-details-grid">
          <div className="diet-choice-group">
            <label className="diet-field-label">
              <span>Diet type</span>
              <div className="diet-select-wrap">
                <select
                  name="dietType"
                  value={dietTypeVal}
                  onChange={(e) => setDietTypeVal(e.target.value)}
                >
                  {dietChoices.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
                <ChevronDown
                  size={15}
                  className="diet-select-chevron"
                  aria-hidden="true"
                />
              </div>
            </label>
            <div className="diet-quick-chips" aria-hidden="true">
              {dietChoices.map((v) => (
                <button
                  type="button"
                  tabIndex={-1}
                  key={v}
                  className={
                    "diet-quick-chip " + (dietTypeVal === v ? "is-active" : "")
                  }
                  onClick={() => setDietTypeVal(v)}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          <div className="diet-choice-group">
            <label className="diet-field-label">
              <span>Goal</span>
              <div className="diet-select-wrap">
                <select
                  name="goal"
                  value={goalVal}
                  onChange={(e) => setGoalVal(e.target.value)}
                >
                  {goalChoices.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
                <ChevronDown
                  size={15}
                  className="diet-select-chevron"
                  aria-hidden="true"
                />
              </div>
            </label>
            <div className="diet-quick-chips" aria-hidden="true">
              {goalChoices.map((v) => (
                <button
                  type="button"
                  tabIndex={-1}
                  key={v}
                  className={
                    "diet-quick-chip " + (goalVal === v ? "is-active" : "")
                  }
                  onClick={() => setGoalVal(v)}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          <label className="diet-field-label diet-prefs-field">
            <span>Foods you prefer or avoid (optional)</span>
            <input
              name="preferences"
              defaultValue={plan?.preferences}
              placeholder="e.g. No nuts, less spicy food, lactose-free…"
              maxLength={500}
            />
          </label>
        </div>

        <details className="diet-targets-accordion" open={!!plan?.targets || hasAnyTarget}>
          <summary className="diet-targets-summary">
            <span className="diet-targets-title">
              <Target size={16} />
              <span>Daily targets (optional)</span>
            </span>
            <span className="diet-targets-pill">
              {targetSummaryText || "Set macro goals to track progress"}
            </span>
            <ChevronDown size={16} className="diet-accordion-chevron" aria-hidden="true" />
          </summary>
          <div className="diet-targets-body">
            {plan?.targets && (
              <Field
                label="Previous target notes"
                name="targets"
                value={plan.targets}
                required={false}
              />
            )}
            <div className="diet-targets-grid">
              {macros.map((k) => (
                <label
                  key={k}
                  className={"diet-target-box is-" + k}
                >
                  <span className="diet-target-label">
                    <i style={{ background: macroColors[k] }} />
                    {labels[k]}
                  </span>
                  <div className="diet-target-input-wrap">
                    <input
                      type="number"
                      min="0"
                      max="100000"
                      step="any"
                      placeholder="—"
                      className="diet-tabular"
                      value={targets[k] ?? ""}
                      onChange={(e) =>
                        setTargets({
                          ...targets,
                          [k]:
                            e.target.value === ""
                              ? undefined
                              : Number(e.target.value),
                        })
                      }
                    />
                    <span className="diet-target-unit">
                      {k === "kcal" ? "kcal" : "g"}
                    </span>
                  </div>
                </label>
              ))}
            </div>
            {hasAnyTarget && (
              <div className="diet-targets-split">
                <small>Target energy split</small>
                <MacroSplitBar values={targets} />
              </div>
            )}
          </div>
        </details>
      </section>

      <input
        type="hidden"
        name="dailyTargets"
        value={JSON.stringify(targets)}
      />

      {/* STEP 02: MEAL PLANNER + STICKY NUTRITION COMMAND CENTER */}
      <div className="diet-layout">
        <div className="diet-planner-col">
          <div className="diet-section-head diet-planner-head">
            <span className="diet-step-badge is-orange">02</span>
            <div className="grow">
              <h3>Meal planner</h3>
              <p className="diet-section-sub">
                Build daily meals by searching verified USDA foods or entering macros manually.
              </p>
            </div>
            <span className="diet-readiness-chip diet-tabular">
              {error ? (
                <>
                  <Layers size={13} />
                  {readyFoodCount}/{rows.length} ready
                </>
              ) : (
                <>
                  <CheckCircle2 size={13} />
                  All {rows.length} ready
                </>
              )}
            </span>
          </div>

          {/* DAY SWITCHER BAR */}
          <div className="diet-day-bar">
            <div className="diet-day-pills" role="tablist" aria-label="Quick day selector">
              {orderedDays.map((d) => {
                const count = groups.filter((g) => g.day === d).length;
                const active = day === d;
                return (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={active}
                    key={d}
                    className={
                      "diet-day-pill " +
                      (active ? "is-active " : "") +
                      (count > 0 ? "has-meals" : "")
                    }
                    onClick={() => setDay(d)}
                  >
                    <span>{dayShort(d)}</span>
                    {count > 0 && <b aria-hidden="true">{count}</b>}
                  </button>
                );
              })}
            </div>
            <label className="diet-field-label diet-day-select-label">
              <span>Plan day</span>
              <div className="diet-select-wrap">
                <select value={day} onChange={(e) => setDay(e.target.value)}>
                  {orderedDays.map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </select>
                <ChevronDown
                  size={14}
                  className="diet-select-chevron"
                  aria-hidden="true"
                />
              </div>
            </label>
          </div>

          {/* MEAL CARDS */}
          <div className="diet-meals-stack">
            {sourceMeals.map((g, mealIdx) => {
              const Icon = getMealIcon(g.name || "Custom");
              const mealSum = sumMacros(g.foods.map((f) => f.row));
              const hasMealMacros = macros.some((k) => mealSum[k] != null);
              return (
                <section className="diet-meal" key={g.id}>
                  <div className="diet-meal-header">
                    <div className="diet-meal-icon-box" aria-hidden="true">
                      <Icon size={18} />
                    </div>
                    <div className="diet-meal-title-controls">
                      <label className="diet-field-label diet-meal-select-field">
                        <span>Meal</span>
                        <div className="diet-select-wrap">
                          <select
                            value={mealNames.includes(g.name) ? g.name : "Custom"}
                            onChange={(e) =>
                              change(g.id, {
                                name:
                                  e.target.value === "Custom"
                                    ? ""
                                    : e.target.value,
                              })
                            }
                          >
                            {[...mealNames, "Custom"].map((m) => (
                              <option key={m}>{m}</option>
                            ))}
                          </select>
                          <ChevronDown
                            size={14}
                            className="diet-select-chevron"
                            aria-hidden="true"
                          />
                        </div>
                      </label>
                      {!mealNames.includes(g.name) && (
                        <label className="diet-field-label diet-meal-custom-field">
                          <span>Custom meal name</span>
                          <input
                            required
                            placeholder="e.g. Pre-workout shake"
                            value={g.name}
                            onChange={(e) =>
                              change(g.id, { name: e.target.value })
                            }
                          />
                        </label>
                      )}
                    </div>
                    <div className="diet-meal-header-right">
                      {hasMealMacros && (
                        <span className="diet-meal-kcal-badge diet-tabular">
                          <Flame size={12} />
                          {mealSum.kcal != null ? `${mealSum.kcal} kcal` : "—"}
                        </span>
                      )}
                      <button
                        type="button"
                        className="diet-remove-meal"
                        onClick={() => set(groups.filter((v) => v.id !== g.id))}
                        aria-label="Remove meal"
                        title={`Remove meal ${mealIdx + 1}`}
                      >
                        <Trash2 size={14} />
                        <span className="diet-sr-only">Remove meal</span>
                      </button>
                    </div>
                  </div>

                  <div className="diet-foods-list">
                    {g.foods.map((f, fIdx) => (
                      <FoodRow
                        key={f.id}
                        index={fIdx}
                        row={{ ...f.row, name: g.name }}
                        change={(row) =>
                          change(g.id, {
                            foods: g.foods.map((v) =>
                              v.id === f.id ? { ...v, row } : v,
                            ),
                          })
                        }
                        remove={() =>
                          change(g.id, {
                            foods: g.foods.filter((v) => v.id !== f.id),
                          })
                        }
                      />
                    ))}
                  </div>

                  <div className="diet-meal-footer">
                    <button
                      type="button"
                      className="diet-add-food-btn"
                      onClick={() =>
                        change(g.id, {
                          foods: [...g.foods, freshFood(g.name, day)],
                        })
                      }
                    >
                      <Plus size={15} />
                      Add food
                    </button>
                    <p className="diet-meal-subtotal diet-tabular">
                      Meal total · {dailyText(g.foods.map((f) => f.row))}
                    </p>
                  </div>
                </section>
              );
            })}

            {!sourceMeals.length && (
              <div className="diet-empty-day-card">
                <UtensilsCrossed size={24} />
                <div>
                  <b>No meals scheduled for {day}</b>
                  <p>Add your first meal below or copy another day’s schedule.</p>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            className="diet-add-meal-btn"
            onClick={() => {
              const name =
                mealNames.find(
                  (n) => !groups.some((g) => g.day === day && g.name === n),
                ) || "";
              set([
                ...groups,
                { id: uid(), name, day, foods: [freshFood(name, day)] },
              ]);
            }}
          >
            <Plus size={17} />
            Add meal
          </button>

          {/* COPY SCHEDULE BAR */}
          <div className="diet-copy-bar">
            <div className="diet-copy-meta">
              <Copy size={16} />
              <div>
                <b>Duplicate {day}’s schedule</b>
                <small>
                  Copy {sourceMeals.length}{" "}
                  {sourceMeals.length === 1 ? "meal" : "meals"} to another weekday.
                </small>
              </div>
            </div>
            <div className="diet-copy-controls">
              <label className="diet-field-label">
                <span>Copy meals to</span>
                <div className="diet-select-wrap">
                  <select value={dest} onChange={(e) => setDest(e.target.value)}>
                    {days.slice(1).map((d) => (
                      <option key={d}>{d}</option>
                    ))}
                  </select>
                  <ChevronDown
                    size={14}
                    className="diet-select-chevron"
                    aria-hidden="true"
                  />
                </div>
              </label>
              <button
                type="button"
                className="secondary diet-copy-btn"
                disabled={
                  day === dest || !sourceMeals.length || copiedFoodCount > 150
                }
                onClick={() => {
                  if (
                    destinationMeals.length &&
                    !window.confirm(`Replace the meals scheduled for ${dest}?`)
                  )
                    return;
                  set([
                    ...groups.filter((g) => g.day !== dest),
                    ...sourceMeals.map((g) => ({
                      ...g,
                      id: uid(),
                      day: dest,
                      foods: g.foods.map((f) => ({ ...f, id: uid() })),
                    })),
                  ]);
                  setDay(dest);
                }}
              >
                <Copy size={14} />
                Copy to other day
              </button>
            </div>
            {copiedFoodCount > 150 && (
              <p role="status" className="diet-copy-limit">
                A plan can contain up to 150 food entries.
              </p>
            )}
          </div>
        </div>

        {/* STICKY DAILY NUTRITION COMMAND CENTER */}
        <section
          aria-label="Daily nutrition summary"
          className="diet-summary"
        >
          <div className="diet-summary-top">
            <div>
              <p className="diet-summary-eyebrow">
                <i />
                Live estimate
              </p>
              <h3>Daily nutrition</h3>
              <small className="diet-summary-sub">
                {day} · {today.length} {today.length === 1 ? "food" : "foods"}
                {day !== days[0] ? " (incl. Every day)" : ""}
              </small>
            </div>
          </div>

          <div className="diet-summary-cards">
            {macros.map((k) => {
              const known = today.filter((r) => r[k] != null),
                sum = known.reduce((a, r) => a + r[k]!, 0),
                formatted = known.length ? Number(sum.toFixed(1)) : "—",
                target = targets[k],
                pct =
                  target && target > 0
                    ? Math.round((sum / target) * 100)
                    : null;

              if (k === "kcal") {
                return (
                  <section className="diet-summary-hero-card" key={k}>
                    <div className="diet-ring-wrap">
                      <CalorieRing
                        current={known.length ? sum : undefined}
                        target={target}
                        protein={todayTotals.protein}
                        carbs={todayTotals.carbs}
                        fat={todayTotals.fat}
                      />
                      <div className="diet-ring-center">
                        <small>{labels[k]}</small>
                        <strong className="diet-tabular">
                          {formatted} {k === "kcal" ? "kcal" : "g"}
                        </strong>
                        {pct != null && (
                          <span className="diet-ring-pct diet-tabular">
                            {pct}% of goal
                          </span>
                        )}
                      </div>
                    </div>
                    {!!target && (
                      <div className="diet-hero-progress">
                        <progress max={target} value={sum} />
                        <div className="diet-target-meta diet-tabular">
                          <small>Target {target} kcal</small>
                          {kcalDelta != null && (
                            <small
                              className={
                                kcalDelta > 0
                                  ? "is-over"
                                  : kcalDelta === 0
                                    ? "is-hit"
                                    : ""
                              }
                            >
                              {kcalDelta === 0
                                ? "On target"
                                : kcalDelta > 0
                                  ? `+${kcalDelta} over`
                                  : `${Math.abs(kcalDelta)} left`}
                            </small>
                          )}
                        </div>
                      </div>
                    )}
                  </section>
                );
              }

              return (
                <section className={"diet-summary-macro-card is-" + k} key={k}>
                  <div className="diet-summary-macro-head">
                    <small>
                      <i style={{ background: macroColors[k] }} />
                      {labels[k]}
                    </small>
                    {pct != null && (
                      <span className="diet-macro-pct diet-tabular">{pct}%</span>
                    )}
                  </div>
                  <strong className="diet-tabular">
                    {formatted} g
                  </strong>
                  {!!target && (
                    <>
                      <progress max={target} value={sum} />
                      <small className="diet-tabular">Target {target}</small>
                    </>
                  )}
                </section>
              );
            })}
          </div>

          <div className="diet-summary-split-block">
            <div className="diet-summary-split-head">
              <small>Macro energy balance</small>
              <small className="diet-tabular">
                {todayTotals.kcal != null ? `${todayTotals.kcal} kcal` : "—"}
              </small>
            </div>
            <MacroSplitBar values={todayTotals} dark />
          </div>

          {hasUnknownToday && (
            <div className="diet-summary-footnote">
              <Info size={13} aria-hidden="true" />
              <small>Totals include only recorded nutrients.</small>
            </div>
          )}
        </section>
      </div>

      <input type="hidden" name="foodRows" value={JSON.stringify(rows)} />

      {error && (
        <label className="diet-validation">
          <AlertCircle size={16} aria-hidden="true" />
          <span>{error}</span>
          <input
            className="diet-check"
            aria-label="Incomplete meal planner"
            required
            value=""
            onChange={() => {}}
            onInvalid={(e) => e.currentTarget.setCustomValidity(error)}
          />
        </label>
      )}
    </div>
  );
}

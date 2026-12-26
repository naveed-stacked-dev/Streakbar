"use client";
import { useEffect, useRef, useState } from "react";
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
const macros = ["kcal", "protein", "carbs", "fat"] as const;
type Macro = (typeof macros)[number];
export type Meal = {
  name: string;
  portion: string;
  quantity?: number;
  unit?: string;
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
function totals(rows: Meal[]) {
  return macros
    .filter((k) => rows.some((r) => r[k] != null))
    .map(
      (k) =>
        k +
        " " +
        Math.round(rows.reduce((n, r) => n + (r[k] || 0), 0) * 10) / 10 +
        (k === "kcal" ? "" : " g"),
    )
    .join(" · ");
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
  return (
    <div>
      <p>
        {[plan.dietType, plan.goal, plan.targets, plan.preferences]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {(day
        ? [day]
        : Array.from(new Set(rows.map((m) => m.day || "Every day")))
      ).map((d) => {
        const foods = rows.filter(
          (m) => !m.day || m.day === "Every day" || m.day === d,
        );
        return (
          <section key={d} className="foot">
            <h3>{d}</h3>
            {Array.from(new Set(foods.map((m) => m.name))).map((name) => {
              const group = foods.filter((m) => m.name === name);
              return (
                <div className="meal" key={name}>
                  <b>{name}</b>
                  {group.map((m, i) => (
                    <p key={i}>
                      {m.food} {m.portion}
                      <small>
                        {macros.some((k) => m[k] != null) &&
                          (m.estimated ? "Estimated · " : "Manual · ") +
                            totals([m])}{" "}
                        {m.mode === "unknown" && "Nutrition unknown ? "}
                        {m.instructions}
                      </small>
                    </p>
                  ))}
                  {group.some((m) => macros.some((k) => m[k] != null)) && (
                    <small>Meal total · {totals(group)}</small>
                  )}
                </div>
              );
            })}
            {foods.some((m) => macros.some((k) => m[k] != null)) && (
              <p>Recorded daily total · {totals(foods)}</p>
            )}
          </section>
        );
      })}
      {!rows.length && <p>No meals scheduled for this day.</p>}
      <p>{plan.notes}</p>
    </div>
  );
}
type Food = { id: number; name: string; reference: Record<Macro, number> };
const cache = new Map<string, Food[]>();
const labels = {
  kcal: "Calories",
  protein: "Protein",
  carbs: "Carbs",
  fat: "Fat",
};
const units = ["g", "kg", "ml", "serving", "piece"];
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
function calculate(row: Meal): Meal {
  const grams =
    row.unit === "g" ? 1 : row.unit === "kg" ? 1000 : row.gramsPerUnit;
  const result = { ...row, portion: [row.quantity, row.unit].join(" ").trim() };
  if (row.mode === "estimated") {
    Object.assign(result, cleared);
    if (grams && row.quantity && row.reference)
      for (const k of macros)
        result[k] =
          Math.round((row.reference[k] * row.quantity * grams) / 10) / 10;
  }
  return result;
}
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
}: {
  row: Meal;
  change: (v: Meal) => void;
  remove: () => void;
}) {
  const [choices, setChoices] = useState<Food[]>([]),
    [status, setStatus] = useState("");
  const query = (row.food || "").trim().toLowerCase();
  useEffect(() => {
    setChoices([]);
    setStatus("");
    if (query.length < 2 || row.mode) return;
    const cached = cache.get(query);
    if (cached) {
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
  return (
    <div className="diet-food">
      <label>
        Food
        <input
          required
          maxLength={160}
          value={row.food || ""}
          placeholder="Search foods, e.g. cooked rice"
          onChange={(e) =>
            update({
              ...cleared,
              food: e.target.value,
              mode: undefined,
              reference: undefined,
              estimated: false,
            })
          }
        />
      </label>
      {status && <small role="status">{status}</small>}
      {!row.mode && choices.length > 0 && (
        <div className="food-options" aria-label="Matching foods">
          {choices.map((f) => (
            <button
              type="button"
              key={f.id}
              onClick={() =>
                update({
                  food: f.name,
                  reference: f.reference,
                  mode: "estimated",
                  estimated: true,
                })
              }
            >
              {f.name}
            </button>
          ))}
        </div>
      )}
      <div className="formgrid">
        <label>
          Quantity
          <input
            type="number"
            required
            min="0.000001"
            step="any"
            value={row.quantity ?? ""}
            onChange={(e) =>
              update({
                quantity: e.target.value ? Number(e.target.value) : undefined,
              })
            }
          />
        </label>
        <label>
          Unit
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
        </label>
      </div>
      {row.mode === "estimated" && !["g", "kg"].includes(row.unit!) && (
        <label>
          Measured grams per {row.unit}
          <input
            type="number"
            required
            min="0.000001"
            step="any"
            value={row.gramsPerUnit ?? ""}
            onChange={(e) =>
              update({ gramsPerUnit: Number(e.target.value) || undefined })
            }
          />
        </label>
      )}
      {row.mode === "estimated" && <small>Estimated · {totals([row])}</small>}
      {row.mode !== "estimated" && (
        <label>
          Nutrition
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
        </label>
      )}
      {row.mode === "manual" && (
        <div className="formgrid">
          {macros.map((k) => (
            <label key={k}>
              {labels[k]} per portion ({k === "kcal" ? "kcal" : "g"})
              <input
                type="number"
                min="0"
                max="100000"
                step="any"
                required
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
      {issue(row) && <small>{issue(row)}</small>}
      <button type="button" className="textbtn" onClick={remove}>
        Remove food
      </button>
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
  return (
    <>
      <p>{[plan.goal, plan.dietType].filter(Boolean).join(" · ")}</p>
      <small>
        {new Set(plan.meals.map((m) => (m.day || days[0]) + m.name)).size} meals
      </small>
      <p>
        Today ·{" "}
        {dailyText(
          plan.meals.filter(
            (m) => !m.day || m.day === days[0] || m.day === day,
          ),
        )}
      </p>
    </>
  );
}
export function DietFields({ plan }: { plan?: Partial<DietContent> }) {
  const [groups, set] = useState(() => loadGroups(plan?.meals)),
    [day, setDay] = useState(groups[0].day),
    [dest, setDest] = useState("Monday"),
    [targets, setTargets] = useState(plan?.dailyTargets || {});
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
  return (
    <div ref={builder} className="diet-builder">
      <h3>Plan details</h3>
      <div className="formgrid">
        {(
          [
            [
              "Diet type",
              "dietType",
              ["Vegetarian", "Non-vegetarian", "Eggetarian", "Vegan", "Custom"],
            ],
            [
              "Goal",
              "goal",
              ["Muscle Gain", "Fat Loss", "Maintenance", "Custom"],
            ],
          ] as const
        ).map(([label, key, opts]) => (
          <label key={key}>
            {label}
            <select name={key} defaultValue={plan?.[key] || opts[0]}>
              {Array.from(
                new Set([...opts, ...(plan?.[key] ? [plan[key]!] : [])]),
              ).map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        ))}
        <label>
          Foods you prefer or avoid (optional)
          <input
            name="preferences"
            defaultValue={plan?.preferences}
            placeholder="e.g. No nuts, less spicy food"
            maxLength={500}
          />
        </label>
      </div>
      <details open={!!plan?.targets}>
        <summary>Daily targets (optional)</summary>
        {plan?.targets && (
          <Field
            label="Previous target notes"
            name="targets"
            value={plan.targets}
            required={false}
          />
        )}
        <div className="formgrid">
          {macros.map((k) => (
            <label key={k}>
              {labels[k]} ({k === "kcal" ? "kcal" : "g"})
              <input
                type="number"
                min="0"
                max="100000"
                step="any"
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
            </label>
          ))}
        </div>
      </details>
      <input
        type="hidden"
        name="dailyTargets"
        value={JSON.stringify(targets)}
      />
      <div className="diet-layout">
        <div>
          <h3>Meal planner</h3>
          <label>
            Plan day
            <select value={day} onChange={(e) => setDay(e.target.value)}>
              {[days[0], ...days.slice(2), days[1]].map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </label>
          {groups
            .filter((g) => g.day === day)
            .map((g) => (
              <section className="diet-meal" key={g.id}>
                <label>
                  Meal
                  <select
                    value={mealNames.includes(g.name) ? g.name : "Custom"}
                    onChange={(e) =>
                      change(g.id, {
                        name: e.target.value === "Custom" ? "" : e.target.value,
                      })
                    }
                  >
                    {[...mealNames, "Custom"].map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </label>
                {!mealNames.includes(g.name) && (
                  <label>
                    Custom meal name
                    <input
                      required
                      value={g.name}
                      onChange={(e) => change(g.id, { name: e.target.value })}
                    />
                  </label>
                )}
                {g.foods.map((f) => (
                  <FoodRow
                    key={f.id}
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
                <p>Meal total · {dailyText(g.foods.map((f) => f.row))}</p>
                <button
                  type="button"
                  onClick={() =>
                    change(g.id, {
                      foods: [...g.foods, freshFood(g.name, day)],
                    })
                  }
                >
                  Add food
                </button>{" "}
                <button
                  type="button"
                  onClick={() => set(groups.filter((v) => v.id !== g.id))}
                >
                  Remove meal
                </button>
              </section>
            ))}
          <button
            type="button"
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
            Add meal
          </button>
          <label>
            Copy meals to
            <select value={dest} onChange={(e) => setDest(e.target.value)}>
              {days.slice(1).map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </label>
          <button
            type="button"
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
            Copy to other day
          </button>
          {copiedFoodCount > 150 && (
            <p role="status">A plan can contain up to 150 food entries.</p>
          )}
        </div>
        <section aria-label="Daily nutrition summary" className="diet-summary">
          <h3>Daily nutrition</h3>
          <small>{day} · Estimated totals</small>
          <div>
            {macros.map((k) => {
              const known = today.filter((r) => r[k] != null),
                sum = known.reduce((a, r) => a + r[k]!, 0);
              return (
                <section key={k}>
                  <small>{labels[k]}</small>
                  <strong>
                    {known.length ? Number(sum.toFixed(1)) : "—"}{" "}
                    {k === "kcal" ? "kcal" : "g"}
                  </strong>
                  {!!targets[k] && (
                    <>
                      <progress max={targets[k]} value={sum} />
                      <small>Target {targets[k]}</small>
                    </>
                  )}
                </section>
              );
            })}
          </div>
          {today.some((r) => macros.some((k) => r[k] == null)) && (
            <small>Totals include only recorded nutrients.</small>
          )}
        </section>
      </div>
      <input type="hidden" name="foodRows" value={JSON.stringify(rows)} />
      {error && (
        <label className="diet-validation">
          {error}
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

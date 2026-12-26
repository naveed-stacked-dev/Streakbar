"use client";
import { useEffect, useState } from "react";
import { api } from "./shared/api";
import {
  DietFields,
  DietSummary,
  PlanStats,
  days,
  type DietContent,
} from "./shared/DietEditor";
import { Form, Field } from "./shared/UI";
import type { Action } from "./shared/types";
type Plan = { _id: string; content: DietContent };
export default function DietPlans({
  act,
  overview,
  children,
  hasLegacy,
}: {
  act: Action;
  overview?: string;
  children?: React.ReactNode;
  hasLegacy?: boolean;
}) {
  const [mine, personal] = useState<Plan[]>([]),
    [assigned, assign] = useState<(Plan & { gymName: string })[]>([]),
    [editing, edit] = useState<string | null>(null),
    [tab, setTab] = useState("My Diet Plans"),
    [loading, setLoading] = useState(true),
    [error, err] = useState("");
  async function reload() {
    const [p, a] = await Promise.all([
      api<Plan[]>("/templates/personal"),
      api<(Plan & { gymName: string; content: { kind: string } })[]>(
        "/templates/mine",
      ),
    ]);
    personal(p);
    assign(a.filter((v) => v.content.kind === "diet"));
  }
  useEffect(() => {
    reload()
      .catch((e) => err(e.message))
      .finally(() => setLoading(false));
  }, []);
  const plan = mine.find((p) => p._id === editing);
  if (overview) {
    const day = days[new Date(overview + "T12:00Z").getUTCDay() + 1];
    return (
      <>
        {[...assigned, ...mine]
          .filter((p) =>
            p.content.meals.some(
              (m) => !m.day || m.day === "Every day" || m.day === day,
            ),
          )
          .map((p) => (
            <section className="card" key={p._id}>
              <h2>{p.content.name}</h2>
              <DietSummary plan={p.content} day={day} />
            </section>
          ))}
      </>
    );
  }
  return (
    <>
      <section className="card">
        {editing === null && (
          <>
            <div className="row">
              {["My Diet Plans", "Assigned Diet Plans"].map((v) => (
                <button
                  key={v}
                  aria-pressed={tab === v}
                  className={tab === v ? "primary" : "secondary"}
                  onClick={() => setTab(v)}
                >
                  {v}
                </button>
              ))}
            </div>
            <h2>{tab}</h2>
            {error && <p role="alert">{error}</p>}
            {loading && <p role="status">Loading plans?</p>}
            {tab === "My Diet Plans" && (
              <button className="primary" onClick={() => edit("")}>
                + Create Diet Plan
              </button>
            )}
            {tab === "Assigned Diet Plans" && children}
            {!loading &&
              !error &&
              (tab === "My Diet Plans"
                ? !mine.length
                : !assigned.length && !hasLegacy) && (
                <p>
                  {tab === "My Diet Plans"
                    ? "Create your first meal plan."
                    : "No assigned diet plans yet."}
                </p>
              )}
            <div className="grid2">
              {(tab === "My Diet Plans" ? mine : assigned).map((p) => (
                <article className="card" key={p._id}>
                  <h3>{p.content.name}</h3>
                  {"gymName" in p && <p>{String(p.gymName)}</p>}
                  <PlanStats plan={p.content} />
                  <details>
                    <summary>View plan</summary>
                    <DietSummary plan={p.content} />
                  </details>
                  {tab === "My Diet Plans" && (
                    <>
                      <button onClick={() => edit(p._id)}>Edit</button>{" "}
                      <button
                        onClick={() => {
                          if (confirm("Delete this diet plan?"))
                            act(async () => {
                              await api(
                                "/templates/personal/" + p._id,
                                "DELETE",
                              );
                              await reload();
                            }, "Diet plan deleted.");
                        }}
                      >
                        Delete
                      </button>
                    </>
                  )}
                </article>
              ))}
            </div>
          </>
        )}
        {editing !== null && (
          <Form
            key={editing}
            label="Save diet plan"
            submit={async (f) => {
              const saved = await act(async () => {
                await api(
                  "/templates/personal" + (editing ? "/" + editing : ""),
                  editing ? "PUT" : "POST",
                  {
                    ...Object.fromEntries(f),
                    dailyTargets: JSON.parse(String(f.get("dailyTargets"))),
                    meals: JSON.parse(String(f.get("foodRows"))),
                  },
                );
                await reload();
              }, "Diet plan saved.");
              if (saved) edit(null);
            }}
          >
            <Field label="Plan name" name="name" value={plan?.content.name} />
            <DietFields plan={plan?.content} />
            <Field
              label="Notes"
              name="notes"
              value={plan?.content.notes}
              required={false}
            />
            <button
              type="button"
              onClick={() => {
                if (confirm("Discard changes to this plan?")) edit(null);
              }}
            >
              Cancel
            </button>
          </Form>
        )}
      </section>
    </>
  );
}

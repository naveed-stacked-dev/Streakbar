"use client";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Building2,
  ChevronDown,
  FileText,
  Pencil,
  Plus,
  Salad,
  Trash2,
  UtensilsCrossed,
  ClipboardList,
} from "lucide-react";
import { api } from "./shared/api";
import {
  DietFields,
  DietSummary,
  PlanStats,
  days,
  type DietContent,
} from "./shared/DietEditor";
import { Form } from "./shared/UI";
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

  const activeList = tab === "My Diet Plans" ? mine : assigned;

  return (
    <div className="diet-page">
      {editing === null && (
        <section className="diet-hub">
          <div className="diet-hub-toolbar">
            <div className="diet-segmented-tabs" role="tablist" aria-label="Diet plan categories">
              {[
                { name: "My Diet Plans", count: mine.length },
                { name: "Assigned Diet Plans", count: assigned.length },
              ].map((v) => {
                const active = tab === v.name;
                return (
                  <button
                    key={v.name}
                    type="button"
                    aria-pressed={active}
                    className={"diet-tab-btn " + (active ? "is-active" : "")}
                    onClick={() => setTab(v.name)}
                  >
                    <span>{v.name}</span>
                    <b className="diet-tabular">{v.count}</b>
                  </button>
                );
              })}
            </div>

            {tab === "My Diet Plans" && (
              <button
                type="button"
                className="primary diet-create-btn"
                onClick={() => edit("")}
              >
                <Plus size={16} />
                Create Diet Plan
              </button>
            )}
          </div>

          <div className="diet-hub-heading">
            <div>
              <h2>{tab}</h2>
              <p className="diet-section-sub">
                {tab === "My Diet Plans"
                  ? "Design your own weekly nutrition with verified USDA estimates and live macro tracking."
                  : "Nutrition plans published and assigned to you by your gym or trainer."}
              </p>
            </div>
          </div>

          {error && (
            <p role="alert" className="diet-alert-box">
              {error}
            </p>
          )}
          {loading && (
            <div role="status" className="diet-loading-state">
              <div className="diet-skeleton-card" />
              <div className="diet-skeleton-card" />
              <span className="diet-sr-only">Loading plans…</span>
            </div>
          )}

          {tab === "Assigned Diet Plans" && children && (
            <div className="diet-legacy-stack">{children}</div>
          )}

          {!loading &&
            !error &&
            (tab === "My Diet Plans"
              ? !mine.length
              : !assigned.length && !hasLegacy) && (
              <div className="diet-empty-state">
                <span className="diet-empty-icon" aria-hidden="true">
                  {tab === "My Diet Plans" ? (
                    <Salad size={32} />
                  ) : (
                    <ClipboardList size={32} />
                  )}
                </span>
                <h3>
                  {tab === "My Diet Plans"
                    ? "Build your first nutrition blueprint"
                    : "No assigned diet plans yet"}
                </h3>
                <p>
                  {tab === "My Diet Plans"
                    ? "Create your first meal plan."
                    : "When your gym trainer publishes a diet plan for you, it will appear right here."}
                </p>
                {tab === "My Diet Plans" && (
                  <button
                    type="button"
                    className="primary"
                    onClick={() => edit("")}
                  >
                    <UtensilsCrossed size={16} />
                    Start building a plan
                  </button>
                )}
              </div>
            )}

          {!loading && activeList.length > 0 && (
            <div className="diet-plans-grid">
              {activeList.map((p) => (
                <article className="diet-plan-card" key={p._id}>
                  <div className="diet-plan-card-top">
                    <div className="diet-plan-card-title">
                      <h3>{p.content.name}</h3>
                      {"gymName" in p && (
                        <p className="diet-gym-tag">
                          <Building2 size={13} />
                          {String(p.gymName)}
                        </p>
                      )}
                    </div>
                  </div>

                  <PlanStats plan={p.content} />

                  <details className="diet-plan-expand">
                    <summary>
                      <span>View plan</span>
                      <ChevronDown size={15} className="diet-accordion-chevron" aria-hidden="true" />
                    </summary>
                    <DietSummary plan={p.content} />
                  </details>

                  {tab === "My Diet Plans" && (
                    <div className="diet-plan-card-actions">
                      <button
                        type="button"
                        className="secondary diet-card-edit-btn"
                        onClick={() => edit(p._id)}
                      >
                        <Pencil size={14} />
                        Edit
                      </button>
                      <button
                        type="button"
                        className="diet-card-delete-btn"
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
                        <Trash2 size={14} />
                        Delete
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {editing !== null && (
        <section className="diet-editor-shell">
          <div className="diet-editor-topbar">
            <button
              type="button"
              className="diet-back-btn"
              onClick={() => {
                if (confirm("Discard changes to this plan?")) edit(null);
              }}
            >
              <ArrowLeft size={16} />
              Back to plans
            </button>
            <span className="diet-editor-mode-pill">
              <i />
              {editing ? "Editing diet plan" : "New diet plan"}
            </span>
          </div>

          <div className="diet-editor-form-wrap">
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
              <div className="diet-name-hero">
                <label>
                  Plan name
                  <input
                    name="name"
                    type="text"
                    required
                    defaultValue={plan?.content.name}
                    placeholder="e.g. Lean Bulk — High Protein Vegetarian"
                  />
                </label>
              </div>

              <DietFields plan={plan?.content} />

              <section className="diet-section-card diet-notes-card">
                <div className="diet-section-head">
                  <span className="diet-step-badge is-dark">
                    <FileText size={14} />
                  </span>
                  <div>
                    <h3>Additional notes</h3>
                    <p className="diet-section-sub">
                      Optional hydration reminders, prep tips, or supplement timing.
                    </p>
                  </div>
                </div>
                <label>
                  Notes
                  <textarea
                    name="notes"
                    defaultValue={plan?.content.notes}
                    placeholder="Hydration target (e.g. 3.5L water/day), meal prep tips, pre/post-workout timing…"
                    rows={3}
                  />
                </label>
              </section>

              <button
                type="button"
                className="secondary diet-editor-cancel-btn"
                onClick={() => {
                  if (confirm("Discard changes to this plan?")) edit(null);
                }}
              >
                Cancel
              </button>
            </Form>
          </div>
        </section>
      )}
    </div>
  );
}

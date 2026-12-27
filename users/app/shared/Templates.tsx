"use client";
import { useState, useEffect } from "react";
import { api, field, library } from "./api";
import { DietFields, PlanStats, type DietContent } from "./DietEditor";
import { Form, Field } from "./UI";
import type { Item, Me, Action } from "./types";
type Content = DietContent & {
  name: string;
  description: string;
  kind: "diet" | "workout";
  goals: string[];
  weight: string;
  difficulty: string;
  focus: string;
  meals: { name: string; portion: string }[];
  notes: string;
  schedule: { day: number; items: Item[] }[];
  status: string;
};
type Template = { _id: string; content: Content };
type Assigned = Template & { effective: string; user: string; gymName: string };
export function Templates({ gym }: { gym: string }) {
  const path = "/templates/" + gym,
    [data, load] = useState<{
      templates: Template[];
      members: { _id: string; name: string }[];
      assignments: Assigned[];
    }>(),
    [id, select] = useState(""),
    [opened, open] = useState(false),
    [kind, type] = useState("diet"),
    [error, err] = useState("");
  const t = data?.templates.find((t) => t._id === id)?.content;
  useEffect(() => {
    api<NonNullable<typeof data>>(path)
      .then(load)
      .catch((e) => err(e.message));
  }, [path]);
  async function save(url: string, method: string, b: unknown) {
    try {
      await api(url, method, b);
      load(await api(path));
      err("Saved.");
      return true;
    } catch (e) {
      err((e as Error).message);
      return false;
    }
  }
  return (
    <section className="card">
      <h2>Diet plans and workout templates</h2>
      {!opened && (
        <>
          {!data && !error && <p role="status">Loading plans?</p>}
          {data && !data.templates.length && (
            <p>Create your first reusable plan.</p>
          )}
          <div className="grid2">
            {data?.templates.map((p) => (
              <article key={p._id} className="card">
                <h3>{p.content.name}</h3>
                {p.content.kind === "workout" && (
                  <p>
                    {p.content.goal || p.content.goals.join(", ")} ·{" "}
                    {p.content.dietType || p.content.kind}
                  </p>
                )}
                <p>{p.content.description}</p>
                {p.content.kind === "diet" && <PlanStats plan={p.content} />}
                <button
                  className="textbtn"
                  onClick={() => {
                    open(true);
                    select(p._id);
                    type(p.content.kind);
                  }}
                >
                  Edit / assign
                </button>
              </article>
            ))}
          </div>
          <button
            className="primary"
            onClick={() => {
              open(true);
              select("");
              type("diet");
            }}
          >
            + Create Diet Plan
          </button>
        </>
      )}
      {opened && (
        <>
          <button
            onClick={() => {
              if (confirm("Discard unsaved changes and return to plans?"))
                open(false);
            }}
          >
            Back to plans
          </button>
          <Form
            key={id}
            label="Save template"
            submit={async (f) => {
              const lines = (k: string) =>
                field(f, k)
                  .split("\n")
                  .map((s) => s.trim())
                  .filter(Boolean);
              const schedule = Array.from({ length: 7 }, (_, day) => ({
                day,
                items: lines("schedule")
                  .filter((s) => Number(s.split("|")[0]) === day)
                  .map((s) => {
                    const [, name, sets, reps, minutes] = s
                      .split("|")
                      .map((v) => v.trim());
                    return {
                      name,
                      sets: sets ? Number(sets) : undefined,
                      reps: reps ? Number(reps) : undefined,
                      minutes: minutes ? Number(minutes) : undefined,
                    };
                  }),
              }));
              const saved = await save(
                path + (id ? "/" + id : ""),
                id ? "PUT" : "POST",
                {
                  ...Object.fromEntries(f),
                  weight: field(f, "weight") || "All",
                  kind,
                  goals: f.getAll("goals"),
                  dailyTargets:
                    kind === "diet"
                      ? JSON.parse(String(f.get("dailyTargets")))
                      : undefined,
                  meals:
                    kind === "diet"
                      ? JSON.parse(String(f.get("foodRows")))
                      : [],
                  schedule,
                  difficulty: field(f, "difficulty") || "beginner",
                  focus: field(f, "focus") || "both",
                },
              );
              if (saved) open(false);
            }}
          >
            <label>
              Type
              <select value={kind} onChange={(e) => type(e.target.value)}>
                <option>diet</option>
                <option>workout</option>
              </select>
            </label>
            <Field name="name" label="Name" value={t?.name} />
            {kind === "workout" ? (
              <>
                <Field
                  name="description"
                  label="Description"
                  value={t?.description}
                />
                <Field
                  name="weight"
                  label="Weight category or range"
                  required={kind === "workout"}
                  value={t?.weight}
                />
                <label>
                  Goals
                  <select name="goals" multiple defaultValue={t?.goals}>
                    {["bulk", "lean", "weight loss"].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
              </>
            ) : (
              <input
                type="hidden"
                name="description"
                value={t?.description || ""}
              />
            )}
            {kind === "diet" ? (
              <DietFields plan={t} />
            ) : (
              <>
                <label>
                  Difficulty
                  <select name="difficulty" defaultValue={t?.difficulty}>
                    {["beginner", "intermediate", "advanced"].map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Focus
                  <select name="focus" defaultValue={t?.focus}>
                    {["cardio", "strength", "both"].map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                </label>
                <details>
                  <summary>Exercise library</summary>
                  {library.join(", ")}
                </details>
                <label>
                  Schedule (weekday 0–6, Sunday first | exercise | sets | reps |
                  minutes)
                  <textarea
                    name="schedule"
                    required
                    defaultValue={t?.schedule
                      .flatMap((d) =>
                        d.items.map((i) =>
                          [d.day, i.name, i.sets, i.reps, i.minutes].join(
                            " | ",
                          ),
                        ),
                      )
                      .join("\n")}
                  />
                </label>
              </>
            )}
            <label>
              Notes
              <textarea name="notes" defaultValue={t?.notes} />
            </label>
            <label>
              Status
              <select
                aria-label="Status"
                name="status"
                defaultValue={t?.status}
              >
                {["draft", "published", "archived"].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          </Form>
          {t?.status === "published" && (
            <Form
              label="Assign template"
              submit={(f) =>
                save(path + "/" + id + "/assign", "POST", Object.fromEntries(f))
              }
            >
              <label>
                Member
                <select aria-label="Member" name="user" required>
                  {data?.members.map((u) => (
                    <option key={u._id} value={u._id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </label>
              <Field name="effective" type="date" label="Effective date" />
            </Form>
          )}
        </>
      )}
      <h3>Assignments</h3>
      {data?.assignments.map((a) => (
        <p key={a._id}>
          {data.members.find((m) => m._id === a.user)?.name} · {a.content.name}{" "}
          · {a.effective}
        </p>
      ))}
      {error && <p role="status">{error}</p>}
    </section>
  );
}
export function AssignedPlans({ m, act }: { m: Me; act: Action }) {
  const weekday = new Date(m.day + "T12:00Z").getUTCDay();
  const personalRest = !m.week.some((w) => w.day === weekday && w.items.length);
  const [rows, set] = useState<Assigned[]>([]),
    [error, err] = useState("");
  useEffect(() => {
    api<Assigned[]>("/templates/mine")
      .then(set)
      .catch((e) => err(e.message));
  }, [m]);
  const isPersonalActive = !m.session.source || m.session.source === "personal";
  return (
    <section className="card assigned-plans-card">
      <div className="cardtop">
        <div>
          <p className="eyebrow">
            <i />
            Trainer assignments
          </p>
          <h2>Assigned plans</h2>
        </div>
        <span className="planner-count-pill sb-tabular">
          {rows.length} active
        </span>
      </div>
      {error && <p className="diet-alert-box" role="alert">{error}</p>}
      <div className="assigned-list">
        {rows.map((a) => {
          const isActive = m.session.source === a._id;
          return (
            <section
              className={"assigned-item " + (isActive ? "is-active" : "")}
              key={a._id}
            >
              <div className="assigned-item-head">
                <div>
                  <h3>{a.content.name}</h3>
                  <p className="assigned-meta">
                    {a.gymName} · Active membership · From {a.effective}
                  </p>
                </div>
                {isActive && (
                  <strong className="assigned-source-badge">
                    Current Today source
                  </strong>
                )}
              </div>
              {(a.content.description || a.content.goals.length > 0) && (
                <p className="muted">
                  {[a.content.description, a.content.goals.join(", ")]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
              {a.content.meals.length > 0 && (
                <div className="assigned-meals">
                  {a.content.meals.map((v, i) => (
                    <span className="assigned-meal-chip" key={i}>
                      <b>{v.name}</b> · {v.portion}
                    </span>
                  ))}
                </div>
              )}
              <div className="assigned-ex-list">
                {Array.from(new Set(a.content.schedule.map((d) => d.day)))
                  .sort()
                  .map((day) =>
                    a.content.schedule
                      .filter((d) => d.day === day)
                      .flatMap((d) => d.items)
                      .map((i, index) => (
                        <div className="row assigned-ex-row" key={day + ":" + index}>
                          <div className="grow">
                            <small className="assigned-weekday">
                              {
                                [
                                  "Sunday",
                                  "Monday",
                                  "Tuesday",
                                  "Wednesday",
                                  "Thursday",
                                  "Friday",
                                  "Saturday",
                                ][day]
                              }
                            </small>
                            <b>{i.name}</b>
                            <small className="sb-tabular">
                              {[
                                i.sets && i.sets + " sets",
                                i.reps && i.reps + " reps",
                                i.minutes && i.minutes + " min",
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </small>
                          </div>
                          <button
                            type="button"
                            className="secondary planner-send-btn"
                            onClick={() =>
                              act(
                                () =>
                                  api("/today", "POST", {
                                    ...i,
                                    assignment: a._id,
                                    plannerDay: day,
                                    index,
                                  }),
                                "Added to Today.",
                              )
                            }
                          >
                            Add to Today
                          </button>
                        </div>
                      )),
                  )}
              </div>
              {a.content.kind === "workout" &&
                !a.content.schedule.some(
                  (d) => d.day === weekday && d.items.length > 0,
                ) && (
                  <p className="muted">No assigned workout scheduled for today.</p>
                )}
              {a.content.notes && <p className="muted">{a.content.notes}</p>}
              {a.content.kind === "workout" && (
                <button
                  type="button"
                  className={isActive ? "secondary" : "primary"}
                  onClick={() =>
                    act(
                      () => api("/templates/source", "PUT", { source: a._id }),
                      "Today’s source updated.",
                    )
                  }
                >
                  Use assigned plan for Today
                </button>
              )}
            </section>
          );
        })}
        {!rows.length && (
          <div className="sb-inline-empty">
            <p className="empty">No effective gym assignments.</p>
          </div>
        )}
      </div>

      <div className={"assigned-personal-bar " + (isPersonalActive ? "is-active" : "")}>
        <div>
          <h3 className="assigned-personal-title">My plans</h3>
          <p className="muted">
            {isPersonalActive
              ? "Current Today source · Personal plan"
              : "Personal weekly schedule"}
          </p>
          {personalRest && (
            <small>Rest day · No personal exercises scheduled for today.</small>
          )}
        </div>
        <button
          type="button"
          className={isPersonalActive ? "secondary" : "primary"}
          onClick={() =>
            act(
              () => api("/templates/source", "PUT", { source: "personal" }),
              "Personal checklist restored.",
            )
          }
        >
          Use personal plan for Today
        </button>
      </div>
    </section>
  );
}

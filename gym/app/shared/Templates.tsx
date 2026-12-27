"use client";
import { useState, useEffect } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ClipboardList,
  Dumbbell,
  Plus,
  Salad,
  Send,
} from "lucide-react";
import { api, field } from "./api";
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

    [error, err] = useState("");
  const t = data?.templates.find((t) => t._id === id)?.content;

  useEffect(() => {
    api<NonNullable<typeof data>>(path + "?kind=diet")
      .then(load)
      .catch((e) => err(e.message));
  }, [path]);

  async function save(url: string, method: string, b: unknown) {
    try {
      await api(url, method, b);
      load(await api(path + "?kind=diet"));
      err("Saved.");
      return true;
    } catch (e) {
      err((e as Error).message);
      return false;
    }
  }

  return (
    <div className="gp-templates-page">
      <section className="card gp-card">
        <div className="cardtop">
          <div>
            <p className="eyebrow">
              <i />
              Reusable library
            </p>
            <h2>Diet plans</h2>
          </div>
          {!opened && (
            <button
              type="button"
              className="primary gp-shadow-btn"
              onClick={() => {
                open(true);
                select("");

              }}
            >
              <Plus size={15} />
              + Create Diet Plan
            </button>
          )}
        </div>

        {!opened && (
          <>
            {!data && !error && (
              <p role="status" className="muted">
                Loading plans…
              </p>
            )}
            {data && !data.templates.length && (
              <div className="gp-empty-box">
                <Salad size={24} />
                <p>Create your first reusable plan.</p>
              </div>
            )}
            <div className="gp-template-grid">
              {data?.templates.map((p) => (
                <article key={p._id} className="gp-template-card">
                  <div className="gp-template-head">
                    <span
                      className={
                        "gp-badge " +
                        (p.content.kind === "diet" ? "is-orange" : "is-dark")
                      }
                    >
                      {p.content.kind === "diet" ? (
                        <Salad size={12} />
                      ) : (
                        <Dumbbell size={12} />
                      )}
                      {p.content.kind}
                    </span>
                    <span
                      className={
                        "gp-status-pill is-" +
                        (p.content.status || "draft").toLowerCase()
                      }
                    >
                      {p.content.status || "draft"}
                    </span>
                  </div>
                  <h3>{p.content.name}</h3>
                  {p.content.kind === "workout" && (
                    <p className="muted">
                      {p.content.goal || p.content.goals.join(", ")} ·{" "}
                      {p.content.dietType || p.content.kind}
                    </p>
                  )}
                  {p.content.description && (
                    <p className="gp-template-desc">{p.content.description}</p>
                  )}
                  {p.content.kind === "diet" && <PlanStats plan={p.content} />}
                  <button
                    type="button"
                    className="secondary gp-template-edit"
                    onClick={() => {
                      open(true);
                      select(p._id);
                      
                    }}
                  >
                    Edit / assign
                  </button>
                </article>
              ))}
            </div>
          </>
        )}

        {opened && (
          <div className="gp-template-editor">
            <button
              type="button"
              className="secondary gp-back-btn"
              onClick={() => {
                if (confirm("Discard unsaved changes and return to plans?"))
                  open(false);
              }}
            >
              <ArrowLeft size={15} />
              Back to plans
            </button>

            <Form
              key={id}
              label="Save template"
              submit={async (f) => {
                const saved = await save(
                  path + (id ? "/" + id : ""),
                  id ? "PUT" : "POST",
                  {
                    ...Object.fromEntries(f),
                    weight: field(f, "weight") || "All",
                    kind: "diet",
                    goals: [],
                    dailyTargets: JSON.parse(String(f.get("dailyTargets"))),
                    meals: JSON.parse(String(f.get("foodRows"))),
                    schedule: [],
                    difficulty: field(f, "difficulty") || "beginner",
                    focus: field(f, "focus") || "both",
                  },
                );
                if (saved) open(false);
              }}
            >
              <Field name="name" label="Name" value={t?.name} />
              <input type="hidden" name="description" value={t?.description || ""} />
              <DietFields plan={t} />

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
              <div className="gp-assign-box">
                <div className="gp-role-assign-head">
                  <Send size={16} />
                  <h3>Assign this template to a member</h3>
                </div>
                <Form
                  label="Assign template"
                  submit={(f) =>
                    save(
                      path + "/" + id + "/assign",
                      "POST",
                      Object.fromEntries(f),
                    )
                  }
                >
                  <div className="formgrid">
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
                  </div>
                </Form>
              </div>
            )}
          </div>
        )}

        {error && (
          <p
            role="status"
            className={error === "Saved." ? "gp-status-msg" : "gp-alert-error"}
          >
            {error !== "Saved." && <AlertCircle size={15} />}
            <span>{error}</span>
          </p>
        )}
      </section>

      <section className="card gp-card">
        <div className="cardtop">
          <div>
            <p className="eyebrow">
              <i />
              Active rollout
            </p>
            <h3>Assignments</h3>
          </div>
          <span className="sq">
            <ClipboardList size={17} />
          </span>
        </div>
        {data?.assignments.length ? (
          <div className="gp-assign-list">
            {data.assignments.map((a) => (
              <div className="gp-assign-row" key={a._id}>
                <b>{data.members.find((m) => m._id === a.user)?.name}</b>
                <span>{a.content.name}</span>
                <small className="gp-tabular">{a.effective}</small>
              </div>
            ))}
          </div>
        ) : (
          <p className="muted">No template assignments yet.</p>
        )}
      </section>
    </div>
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
  return (
    <section className="card">
      <h2>Assigned plans</h2>
      {error && <p>{error}</p>}
      {rows.map((a) => (
        <section className="foot" key={a._id}>
          <h3>{a.content.name}</h3>
          <p>
            {a.gymName} · Active membership · From {a.effective}
          </p>
          <p>
            {a.content.description} · {a.content.goals.join(", ")}
          </p>
          {a.content.meals.map((v, i) => (
            <p key={i}>
              {v.name} · {v.portion}
            </p>
          ))}
          {Array.from(new Set(a.content.schedule.map((d) => d.day)))
            .sort()
            .map((day) =>
              a.content.schedule
                .filter((d) => d.day === day)
                .flatMap((d) => d.items)
                .map((i, index) => (
                  <div className="row" key={day + ":" + index}>
                    <div className="grow">
                      <small>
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
                      <small>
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
                      className="textbtn"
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
          {a.content.kind === "workout" &&
            !a.content.schedule.some(
              (d) => d.day === weekday && d.items.length > 0,
            ) && <p>No assigned workout scheduled for today.</p>}
          <p>{a.content.notes}</p>
          {m.session.source === a._id && <strong>Current Today source</strong>}
          {a.content.kind === "workout" && (
            <button
              className="secondary"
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
      ))}
      {!rows.length && <p>No effective gym assignments.</p>}
      <h2 className="foot">My plans</h2>
      {personalRest && (
        <p>Rest day · No personal exercises scheduled for today.</p>
      )}
      <p>
        {!m.session.source || m.session.source === "personal"
          ? "Current Today source · Personal plan"
          : "Personal weekly schedule"}
      </p>
      <button
        className="secondary"
        onClick={() =>
          act(
            () => api("/templates/source", "PUT", { source: "personal" }),
            "Personal checklist restored.",
          )
        }
      >
        Use personal plan for Today
      </button>
    </section>
  );
}

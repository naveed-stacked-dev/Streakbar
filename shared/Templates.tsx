"use client";
import { useState, useEffect } from "react";
import { api, field, library } from "./api";
import { Form, Field } from "./UI";
import type { Item, Me, Action } from "./types";
type Content = {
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
    } catch (e) {
      err((e as Error).message);
    }
  }
  return (
    <section className="card">
      <h2>Plan templates</h2>
      <select
        aria-label="Edit template"
        value={id}
        onChange={(e) => {
          select(e.target.value);
          type(
            data?.templates.find((t) => t._id === e.target.value)?.content
              .kind || "diet",
          );
        }}
      >
        <option value="">New template</option>
        {data?.templates.map((t) => (
          <option key={t._id} value={t._id}>
            {t.content.name} · {t.content.status}
          </option>
        ))}
      </select>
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
          await save(path + (id ? "/" + id : ""), id ? "PUT" : "POST", {
            ...Object.fromEntries(f),
            kind,
            goals: f.getAll("goals"),
            meals: lines("meals").map((s) => {
              const [name, portion] = s.split("|");
              return { name, portion };
            }),
            schedule,
            difficulty: field(f, "difficulty") || "beginner",
            focus: field(f, "focus") || "both",
          });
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
        <Field name="description" label="Description" value={t?.description} />
        <Field
          name="weight"
          label="Weight category or range"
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
        {kind === "diet" ? (
          <label>
            Meals (meal | portion per line)
            <textarea
              required
              name="meals"
              defaultValue={t?.meals
                .map((m) => m.name + " | " + m.portion)
                .join("\n")}
            />
          </label>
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
                      [d.day, i.name, i.sets, i.reps, i.minutes].join(" | "),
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
          <select name="status" defaultValue={t?.status}>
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
            <select name="user" required>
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
          {Array.from(new Set(a.content.schedule.map((d) => d.day))).sort().map((day) =>
            a.content.schedule.filter((d) => d.day === day).flatMap((d) => d.items).map((i, index) => (
              <div className="row" key={day + ":" + index}>
                <div className="grow"><small>{["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][day]}</small>
                  <b>{i.name}</b>
                  <small>{[i.sets && i.sets + " sets", i.reps && i.reps + " reps", i.minutes && i.minutes + " min"].filter(Boolean).join(" · ")}</small>
                </div>
                <button className="textbtn" onClick={() => act(() => api("/today", "POST", {
                  ...i, assignment: a._id, plannerDay: day, index,
                }), "Added to Today.")}>Add to Today</button>
              </div>
            ))
          )}
          {a.content.kind === "workout" && !a.content.schedule.some((d) =>
            d.day === new Date(m.day + "T12:00Z").getUTCDay() && d.items.length > 0
          ) && <p>No assigned workout scheduled for today.</p>}
          <p>{a.content.notes}</p>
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
              {m.session.source === a._id
                ? "Current Today source"
                : "Use for Today"}
            </button>
          )}
        </section>
      ))}
      {!rows.length && <p>No effective gym assignments.</p>}
      <h2 className="foot">My plans</h2>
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

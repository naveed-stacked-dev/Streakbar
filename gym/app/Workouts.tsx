"use client";
import { useEffect, useState } from "react";
import { Calendar, Dumbbell, Pencil, Plus, Trash2 } from "lucide-react";
import {
  ExercisePicker,
  weekdays,
  WeekStrip,
} from "../../users/app/shared/WorkoutControls";
import { api } from "./shared/api";
import { Modal } from "./shared/UI";

type Exercise = {
  id?: string;
  name: string;
  sets?: number;
  reps?: number;
  minutes?: number;
};
type Schedule = { day: number; items: Exercise[] }[];
type Plan = {
  name: string;
  description: string;
  schedule: Schedule;
  status: string;
  notes: string;
  difficulty: string;
  focus: string;
  weight: string;
  goals: string[];
};
type Template = { _id: string; content: Plan };
type Catalog = {
  day: string;
  templates: Template[];
  members: { _id: string; name: string; memberId: string }[];
  assignments: { user: string; template: string; effective: string }[];
};
const fields = [
  ["Sets", 100],
  ["Reps", 1000],
  ["Minutes", 1440],
] as const;
function volume(item: Exercise) {
  return [
    item.sets && item.sets + " sets",
    item.reps && item.reps + " reps",
    item.minutes && item.minutes + " min",
  ]
    .filter(Boolean)
    .join(" \u00b7 ");
}

export function Workouts({ gym }: { gym: string }) {
  const [days, setDays] = useState<Record<string, number>>({});
  const path = "/templates/" + gym;
  const [data, setData] = useState<Catalog>();
  const [editor, edit] = useState<Template | null>();
  const [target, assign] = useState<Template>();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [search, filter] = useState("");
  const [selected, choose] = useState<string[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    api<Catalog>(path + "?kind=workout", "GET", undefined, controller.signal)
      .then(setData)
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [path]);
  if (!data) return <p role="status">{error || "Loading workouts..."}</p>;
  const today = new Date(data.day + "T12:00Z").getUTCDay();
  const current = new Map<string, string>();
  for (const a of data.assignments)
    if (a.effective <= data.day && !current.has(a.user))
      current.set(a.user, a.template);
  async function save(plan: Plan) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const saved = await api<Template>(
        path + (editor ? "/" + editor._id : ""),
        editor ? "PUT" : "POST",
        { ...plan, kind: "workout", meals: [] },
      );
      setData(
        (old) =>
          old && {
            ...old,
            templates: [
              saved,
              ...old.templates.filter((t) => t._id !== saved._id),
            ],
          },
      );
      edit(undefined);
      setMessage("Workout saved.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const removals = selected.filter(
    (user) => current.get(user) === target?._id,
  ).length;
  const additions = selected.length - removals;
  async function send(plan: Template, effective: string) {
    if (!selected.length || busy) return;
    setBusy(true);
    setError("");
    const remaining = [...selected];
    try {
      const url = path + "/" + plan._id + "/assign";
      for (const user of selected) {
        const remove = current.get(user) === plan._id;
        const saved = remove
          ? undefined
          : await api<Catalog["assignments"][number]>(url, "POST", {
              user,
              effective,
            });
        if (remove) await api(url + "/" + encodeURIComponent(user), "DELETE");
        setData((old) => {
          if (!old) return old;
          const others = old.assignments.filter(
            (a) => a.user !== user || a.effective > effective,
          );
          return { ...old, assignments: saved ? [saved, ...others] : others };
        });
        remaining.shift();
      }
      setMessage(
        [
          additions &&
            `Assigned to ${additions} ${additions === 1 ? "member" : "members"}.`,
          removals &&
            `Unassigned from ${removals} ${removals === 1 ? "member" : "members"}.`,
        ]
          .filter(Boolean)
          .join(" "),
      );
      assign(undefined);
    } catch (e) {
      choose(remaining);
      setError(
        (e as Error).message +
          " " +
          remaining.length +
          " still selected for retry.",
      );
    } finally {
      setBusy(false);
    }
  }
  function open(plan: Template | null) {
    setMessage("");
    setError("");
    edit(plan);
  }
  if (editor !== undefined)
    return (
      <Builder
        plan={editor?.content}
        initialDay={editor ? (days[editor._id] ?? today) : today}
        today={today}
        save={save}
        cancel={() => edit(undefined)}
        busy={busy}
        error={error}
      />
    );
  return (
    <section className="card gp-card gp-workouts">
      <div className="cardtop">
        <h2>Weekly workouts</h2>
        <button className="primary gp-shadow-btn" onClick={() => open(null)}>
          <Plus size={16} /> Create workout
        </button>
      </div>
      {message && <p role="status">{message}</p>}
      {!data.templates.length && (
        <div className="gp-empty-box">
          <Dumbbell />
          Create a weekly workout to assign to members.
        </div>
      )}
      {data.templates.map((t) => {
        const plan = t.content;
        const count = [...current.values()].filter((id) => id === t._id).length;
        return (
          <article
            key={t._id}
            aria-label={plan.name}
            className="gp-workout-week"
          >
            <div className="gp-workout-heading">
              <div>
                <p className="eyebrow">
                  <i />
                  {plan.status} &middot; <span>{count} assigned</span>
                </p>
                <h2>{plan.name}</h2>
              </div>
              <div className="gp-workout-actions">
                <button className="secondary" onClick={() => open(t)}>
                  <Pencil size={14} /> Edit
                </button>
                {(plan.status === "published" || count > 0) && (
                  <button
                    className="primary"
                    onClick={() => {
                      setMessage("");
                      setError("");
                      choose([]);
                      filter("");
                      assign(t);
                    }}
                  >
                    {plan.status === "published" ? "Assign" : "Unassign"}
                  </button>
                )}
              </div>
            </div>
            {plan.description && <p className="muted">{plan.description}</p>}
            <WorkoutTable
              schedule={plan.schedule}
              today={today}
              day={days[t._id] ?? today}
              setDay={(day) => setDays((prev) => ({ ...prev, [t._id]: day }))}
            />
          </article>
        );
      })}
      {target && (
        <Modal
          title="Manage workout assignments"
          close={() => {
            if (!busy) assign(undefined);
          }}
        >
          <div className="form">
            <h3>{target.content.name}</h3>
            <p>
              {target.content.status === "published" &&
                "Check a member to assign this workout in place of their current gym workout. "}
              Uncheck a member to unassign it. Personal workouts and history
              stay unchanged.
            </p>
            <label>
              Search members
              <input
                type="search"
                value={search}
                onChange={(e) => filter(e.target.value)}
              />
            </label>
            <div className="gp-workout-members">
              {!data.members.length && <p>No active members available.</p>}
              {data.members
                .filter(
                  (m) =>
                    target.content.status === "published" ||
                    current.get(m._id) === target._id,
                )
                .filter((m) =>
                  (m.name + " " + m.memberId)
                    .toLowerCase()
                    .includes(search.trim().toLowerCase()),
                )
                .map((m) => (
                  <label key={m._id}>
                    <input
                      type="checkbox"
                      disabled={busy}
                      checked={
                        (current.get(m._id) === target._id) !==
                        selected.includes(m._id)
                      }
                      onChange={() =>
                        choose((prev) =>
                          prev.includes(m._id)
                            ? prev.filter((id) => id !== m._id)
                            : [...prev, m._id],
                        )
                      }
                    />
                    {m.name} &middot; {m.memberId}{" "}
                    {current.get(m._id) === target._id &&
                      (selected.includes(m._id)
                        ? "(will unassign)"
                        : "(assigned)")}
                  </label>
                ))}
            </div>
            {error && <p role="alert">{error}</p>}
            <button
              className="primary"
              disabled={busy || !selected.length}
              onClick={() => send(target, data.day)}
            >
              {busy
                ? "Saving..."
                : removals && additions
                  ? `Assign (${additions}) and unassign (${removals})`
                  : removals
                    ? `Unassign workout (${removals})`
                    : `Assign workout (${additions})`}
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}

function Builder({
  initialDay,
  plan,
  today,
  save,
  cancel,
  busy,
  error,
}: {
  initialDay: number;
  plan?: Plan;
  today: number;
  save: (p: Plan) => Promise<void>;
  cancel: () => void;
  busy: boolean;
  error: string;
}) {
  const [day, setDay] = useState(initialDay);
  const [schedule, setSchedule] = useState<Schedule>(() =>
    weekdays.map((_, day) => ({
      day,
      items:
        plan?.schedule.filter((d) => d.day === day).flatMap((d) => d.items) ||
        [],
    })),
  );
  const [index, setIndex] = useState<number>();
  const items = schedule[day].items;
  const exercise = index === undefined ? undefined : items[index];
  const replace = (items: Exercise[]) =>
    setSchedule(schedule.map((d) => (d.day === day ? { day, items } : d)));
  const ready = schedule.some((d) => d.items.length);
  return (
    <section className="card gp-card gp-workouts">
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          const get = (key: string) => String(form.get(key) || "").trim();
          void save({
            name: get("name"),
            description: get("description"),
            status: get("status"),
            notes: get("notes"),
            weight: get("weight") || "All",
            difficulty: get("difficulty"),
            focus: get("focus"),
            goals: form.getAll("goals").map(String),
            schedule,
          });
        }}
      >
        <div className="cardtop">
          <h2>{plan ? "Edit workout" : "Create workout"}</h2>
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={cancel}
          >
            Cancel
          </button>
        </div>
        <div className="formgrid">
          <label>
            Workout name
            <input
              name="name"
              required
              pattern=".*\S.*"
              maxLength={160}
              defaultValue={plan?.name}
            />
          </label>
          <label>
            Status
            <select name="status" defaultValue={plan?.status || "published"}>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </select>
          </label>
        </div>
        <label>
          Short description (optional)
          <input
            name="description"
            maxLength={2000}
            defaultValue={plan?.description}
          />
        </label>
        <details>
          <summary>Training goals and notes</summary>
          <div className="formgrid">
            <label>
              Difficulty
              <select name="difficulty" defaultValue={plan?.difficulty}>
                {["beginner", "intermediate", "advanced"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <label>
              Focus
              <select name="focus" defaultValue={plan?.focus || "both"}>
                {["cardio", "strength", "both"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <label>
              Weight range
              <input
                name="weight"
                maxLength={160}
                defaultValue={plan?.weight || "All"}
              />
            </label>
            <label>
              Goals
              <select multiple name="goals" defaultValue={plan?.goals || []}>
                {["bulk", "lean", "weight loss"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Notes
            <textarea
              name="notes"
              maxLength={2000}
              defaultValue={plan?.notes}
            />
          </label>
        </details>
        <WorkoutTable
          schedule={schedule}
          day={day}
          setDay={setDay}
          today={today}
          controls={{
            edit: setIndex,
            remove: (index) => replace(items.filter((_, n) => n !== index)),
          }}
        />
        {error && <p role="alert">{error}</p>}
        {plan && (
          <p className="muted">
            Publishing updates assigned schedules. Sessions already started keep
            their progress.
          </p>
        )}
        <button className="primary" disabled={!ready || busy}>
          {busy ? "Saving..." : "Save workout"}
        </button>
      </form>
      {index !== undefined && (
        <Modal
          title={exercise ? "Edit exercise" : "Add exercise"}
          close={() => setIndex(undefined)}
        >
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const item: Exercise = {
                id: exercise?.id,
                name: String(f.get("name")).trim(),
              };
              if (!item.name) return;
              for (const key of ["sets", "reps", "minutes"] as const)
                if (f.get(key)) item[key] = Number(f.get(key));
              const next = [...items];
              next[index] = item;
              replace(next);
              setIndex(undefined);
            }}
          >
            <ExercisePicker initial={exercise?.name} />
            <div className="formgrid">
              {fields.map(([label, max]) => {
                const name = label.toLowerCase() as "sets" | "reps" | "minutes";
                return (
                  <label key={name}>
                    {label}
                    <input
                      type="number"
                      name={name}
                      min={1}
                      max={max}
                      defaultValue={exercise?.[name]}
                    />
                  </label>
                );
              })}
            </div>
            <button className="primary">
              {exercise ? "Save exercise" : "Add exercise"}
            </button>
          </form>
        </Modal>
      )}
    </section>
  );
}

function WorkoutTable({
  schedule,
  today,
  day,
  setDay,
  controls,
}: {
  schedule: Schedule;
  today: number;
  day: number;
  setDay: (day: number) => void;
  controls?: { edit: (index: number) => void; remove: (index: number) => void };
}) {
  const items = schedule.find((row) => row.day === day)?.items ?? [];
  return (
    <>
      <p className="eyebrow">
        <i />
        Weekly schedule
      </p>
      <WeekStrip
        workouts={schedule}
        day={day}
        set={setDay}
        todayWeekday={today}
      />
      <div className="planner-day-header">
        <div className="planner-day-heading">
          <h2>{weekdays[day]}</h2>
          <span className="planner-count-pill">
            {items.length} {items.length === 1 ? "exercise" : "exercises"}
          </span>
        </div>
        {controls && (
          <button
            type="button"
            className="primary planner-add-btn"
            disabled={items.length >= 80}
            onClick={() => controls.edit(items.length)}
          >
            <Plus size={16} /> Add exercise
          </button>
        )}
      </div>
      <div className="planner-exercise-list">
        {!items.length && (
          <div className="planner-rest-card">
            <Calendar size={24} />
            <div>
              <b>Rest day or unscheduled</b>No exercises scheduled.
            </div>
          </div>
        )}
        {items.map((item, index) => (
          <div key={item.id ?? index} className="planner-exercise-row">
            <span className="planner-ex-num">
              {String(index + 1).padStart(2, "0")}
            </span>
            <span className="planner-ex-icon" aria-hidden="true">
              <Dumbbell size={17} />
            </span>
            <div className="grow">
              <b>{item.name}</b>
              <small>{volume(item) || "Custom exercise"}</small>
            </div>
            {controls && (
              <div className="gp-workout-actions">
                <button
                  type="button"
                  className="iconbtn"
                  aria-label={"Edit " + item.name}
                  onClick={() => controls.edit(index)}
                >
                  <Pencil size={16} />
                </button>
                <button
                  type="button"
                  className="iconbtn"
                  aria-label={"Remove " + item.name}
                  onClick={() => controls.remove(index)}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </>
  );
}

"use client";
import { useState } from "react";
import { Check, Plus, Dumbbell, ArrowUpRight, Trash2 } from "lucide-react";
import { api, library, field, fmt } from "./shared/api";
import { Modal, Form, Field, Empty } from "./shared/UI";
import type { Me, Action, Item } from "./shared/types";
const weekdays = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
export function Add({
  save,
  close,
}: {
  save: (i: Item) => Promise<boolean>;
  close: () => void;
}) {
  return (
    <Modal title="Add exercise" close={close}>
      <Form
        label="Add exercise"
        submit={async (f) => {
          const i: Item = { name: field(f, "name") };
          for (const k of ["sets", "reps", "minutes"] as const) {
            if (field(f, k)) i[k] = Number(field(f, k));
          }
          if (await save(i)) close();
        }}
      >
        <label>
          Exercise
          <input
            aria-label="Exercise"
            list="library"
            name="name"
            placeholder="Choose or enter a custom exercise"
            required
          />
          <datalist id="library">
            {library.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </datalist>
        </label>
        <div className="formgrid">
          {["Sets", "Reps", "Minutes"].map((x) => (
            <Field
              key={x}
              name={x.toLowerCase()}
              label={x}
              type="number"
              required={false}
            />
          ))}
        </div>
      </Form>
    </Modal>
  );
}
function volume(i: Item) {
  return (
    [
      i.sets && i.sets + " sets",
      i.reps && i.reps + " reps",
      i.minutes && i.minutes + " min",
    ]
      .filter(Boolean)
      .join(" · ") || "Custom exercise"
  );
}
export function TodayList({
  m,
  act,
  planner,
}: {
  m: Me;
  act: Action;
  planner: () => void;
}) {
  const [add, set] = useState(false),
    items = m.session.items,
    done = items.filter((i) => i.done).length;
  return (
    <section className="card">
      <div className="cardtop">
        <div>
          <p className="eyebrow">
            {m.session.source && m.session.source !== "personal"
              ? m.session.sourceLabel || "Assigned workout"
              : "Personal plan"}
          </p>
          <h2>Today’s workout</h2>
        </div>
        <span className="sq">
          <Dumbbell size={19} />
        </span>
      </div>
      <div className="between tiny muted">
        <span>Session progress</span>
        <span>
          {done} / {items.length} complete
        </span>
      </div>
      <div className="progress">
        <i
          style={{
            width: (items.length ? (100 * done) / items.length : 0) + "%",
          }}
        />
      </div>
      <div>
        {items.map((i) => (
          <div className="row" key={i.id}>
            <button
              aria-label={(i.done ? "Undo " : "Complete ") + i.name}
              className={"check " + (i.done ? "on" : "")}
              onClick={() =>
                act(
                  () => api("/today/" + i.id, "PUT", { done: !i.done }),
                  i.done ? "Exercise reopened." : "Exercise completed.",
                )
              }
            >
              {i.done && <Check size={15} />}
            </button>
            <div className="grow">
              <b className={i.done ? "done" : ""}>{i.name}</b>
              <small>
                {volume(i)}
                {i.origin === "custom" ? " · Custom for today" : ""}
              </small>
            </div>
            <button
              className="iconbtn"
              aria-label={"Remove " + i.name + " from Today"}
              onClick={() =>
                act(
                  () => api("/today/" + i.id, "DELETE"),
                  "Exercise removed from Today.",
                )
              }
            >
              <Trash2 size={16} />
            </button>
          </div>
        ))}
        {!items.length && (
          <Empty>Your checklist is empty. Add your first exercise.</Empty>
        )}
      </div>
      <div className="between foot">
        <button className="textbtn" onClick={() => set(true)}>
          <Plus size={15} />
          Add exercise
        </button>
        <button className="textbtn" onClick={planner}>
          Planner <ArrowUpRight size={14} />
        </button>
      </div>
      {add && (
        <Add
          close={() => set(false)}
          save={(i) => act(() => api("/today", "POST", i), "Added to Today.")}
        />
      )}
    </section>
  );
}
export function Planner({ m, act }: { m: Me; act: Action }) {
  const [day, set] = useState(new Date(m.day + "T12:00:00Z").getUTCDay()),
    [add, toggle] = useState(false),
    [target, copy] = useState((day + 1) % 7);
  const items = m.week.find((w) => w.day === day)?.items || [];
  const save = (d: number, items: Item[]) =>
    act(() => api("/week/" + d, "PUT", { items }), "Weekly plan saved.");
  return (
    <div className="stack">
      <section className="card">
        <div className="inline">
          {weekdays.map((x, i) => (
            <button
              className={"chip " + (i === day ? "active" : "")}
              key={x}
              onClick={() => set(i)}
            >
              {x.slice(0, 3)}
            </button>
          ))}
        </div>
        <div className="sectionhead">
          <h2>{weekdays[day]}</h2>
          <button className="secondary" onClick={() => toggle(true)}>
            <Plus size={14} />
            Add exercise
          </button>
        </div>
        {items.map((i, n) => (
          <div className="row" key={i.id}>
            <Dumbbell size={17} />
            <div className="grow">
              <b>{i.name}</b>
              <small>
                {volume(i)}
                {i.origin === "custom" ? " · Custom for today" : ""}
              </small>
            </div>
            <button
              title="Add to Today"
              className="textbtn"
              onClick={() =>
                act(
                  () => api("/today", "POST", { ...i, plannerDay: day }),
                  "Added to Today.",
                )
              }
            >
              Add to Today
            </button>
            <button
              aria-label={"Remove " + i.name}
              onClick={() =>
                save(
                  day,
                  items.filter((_, k) => k !== n),
                )
              }
            >
              <Trash2 size={15} />
            </button>
          </div>
        ))}
        {!items.length && <Empty>No exercises scheduled.</Empty>}
        <div className="foot inline">
          <label>
            Copy this plan to{" "}
            <select value={target} onChange={(e) => copy(+e.target.value)}>
              {weekdays.map((x, i) => (
                <option key={x} value={i}>
                  {x}
                </option>
              ))}
            </select>
          </label>
          <button className="secondary" onClick={() => save(target, items)}>
            Replace day’s plan
          </button>
        </div>
      </section>
      <section className="card">
        <h2>Session history</h2>
        {m.history.length ? (
          m.history.map((s) => (
            <details key={s.date} className="foot">
              <summary>
                {fmt(s.date)} · {s.items.filter((i) => i.done).length}/
                {s.items.length} completed
              </summary>
              {s.items.map((i) => (
                <p key={i.id}>
                  {i.done ? "✓" : "○"} {i.name} · {volume(i)}
                </p>
              ))}
            </details>
          ))
        ) : (
          <Empty>Past daily checklists appear here.</Empty>
        )}
      </section>
      {add && (
        <Add
          close={() => toggle(false)}
          save={(i) => save(day, [...items, i])}
        />
      )}
    </div>
  );
}

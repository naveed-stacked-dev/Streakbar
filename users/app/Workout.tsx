"use client";
import { useId, useState } from "react";
import {
  Check,
  Plus,
  Dumbbell,
  ArrowUpRight,
  Trash2,
  Copy,
  History,
  ChevronDown,
  Sparkles,
  CheckCircle2,
  Calendar,
} from "lucide-react";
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

function ExercisePicker() {
  const id = useId();
  const [value, setValue] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const query = value.trim().toLowerCase();
  const matches = library.filter((name) =>
    query.split(/\s+/).every((word) => name.toLowerCase().includes(word)),
  );
  const choices =
    query && !matches.some((name) => name.toLowerCase() === query)
      ? [...matches, "Other"]
      : matches;

  function choose(choice: string) {
    setValue(choice === "Other" ? value.trim() : choice);
    setOpen(false);
    setActive(-1);
  }

  return (
    <div className="exercise-picker">
      <label htmlFor={id}>Exercise</label>
      <input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-autocomplete="list"
        aria-controls={open ? id + "-options" : undefined}
        aria-activedescendant={
          open && active >= 0 ? id + "-" + active : undefined
        }
        name="name"
        autoComplete="off"
        placeholder="Search or enter a custom exercise"
        value={value}
        required
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={() => {
          setOpen(false);
          setActive(-1);
        }}
        onChange={(event) => {
          setValue(event.target.value);
          setActive(-1);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            const next =
              event.key === "ArrowDown"
                ? Math.min(active + 1, choices.length - 1)
                : active < 0
                  ? choices.length - 1
                  : Math.max(0, active - 1);
            setOpen(true);
            setActive(next);
            requestAnimationFrame(() =>
              document
                .getElementById(id + "-" + next)
                ?.scrollIntoView({ block: "nearest" }),
            );
          } else if (open && event.key === "Enter" && active >= 0) {
            event.preventDefault();
            choose(choices[active]);
          } else if (open && event.key === "Escape") {
            event.preventDefault();
            setOpen(false);
            setActive(-1);
          }
        }}
      />
      {open && (
        <ul
          id={id + "-options"}
          className="exercise-options"
          role="listbox"
          aria-label="Exercises"
        >
          {choices.map((choice, index) => (
            <li
              key={choice}
              id={id + "-" + index}
              role="option"
              aria-selected={index === active}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(choice)}
            >
              {choice}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Add({
  save,
  close,
}: {
  save: (i: Item) => Promise<boolean>;
  close: () => void;
}) {
  return (
    <Modal title="Add exercise" close={close}>
      <p className="sb-modal-sub">
        Pick from the exercise library or type any custom movement, then set
        your target volume.
      </p>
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
        <ExercisePicker />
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
    done = items.filter((i) => i.done).length,
    pct = items.length ? Math.round((100 * done) / items.length) : 0,
    allDone = items.length > 0 && done === items.length;

  return (
    <section className={"card workout-today-card " + (allDone ? "is-complete" : "")}>
      <div className="cardtop">
        <div>
          <p className="eyebrow">
            <i />
            {m.session.source && m.session.source !== "personal"
              ? m.session.sourceLabel || "Assigned workout"
              : "Personal plan"}
          </p>
          <h2>Today’s workout</h2>
        </div>
        <span className="sq workout-head-sq">
          {allDone ? <CheckCircle2 size={19} /> : <Dumbbell size={19} />}
        </span>
      </div>

      <div className="workout-progress-wrap">
        <div className="between tiny">
          <span className="muted">
            {allDone ? "Session complete — great work!" : "Session progress"}
          </span>
          <strong className="sb-tabular workout-pct-label">
            {done} / {items.length} complete ({pct}%)
          </strong>
        </div>
        <div className="progress workout-progress-bar">
          <i
            className={allDone ? "is-done" : ""}
            style={{ width: pct + "%" }}
          />
        </div>
      </div>

      <div className="workout-list">
        {items.map((i, idx) => (
          <div className={"workout-row " + (i.done ? "is-done" : "")} key={i.id}>
            <button
              type="button"
              aria-label={(i.done ? "Undo " : "Complete ") + i.name}
              className={"check workout-check " + (i.done ? "on" : "")}
              onClick={() =>
                act(
                  () => api("/today/" + i.id, "PUT", { done: !i.done }),
                  i.done ? "Exercise reopened." : "Exercise completed.",
                )
              }
            >
              {i.done && <Check size={15} />}
            </button>
            <div className="grow workout-row-body">
              <div className="workout-row-title">
                <span className="workout-row-idx sb-tabular">
                  {String(idx + 1).padStart(2, "0")}
                </span>
                <b className={i.done ? "done" : ""}>{i.name}</b>
              </div>
              <small className="workout-row-meta sb-tabular">
                {volume(i)}
                {i.origin === "custom" ? " · Custom for today" : ""}
              </small>
            </div>
            <button
              type="button"
              className="iconbtn workout-trash-btn"
              aria-label={"Remove " + i.name + " from Today"}
              onClick={() =>
                act(
                  () => api("/today/" + i.id, "DELETE"),
                  "Exercise removed from Today.",
                )
              }
            >
              <Trash2 size={15} />
            </button>
          </div>
        ))}
        {!items.length && (
          <div className="sb-empty-box">
            <span className="sb-empty-icon">
              <Dumbbell size={22} />
            </span>
            <div>
              <Empty>Your checklist is empty. Add your first exercise.</Empty>
              <button
                type="button"
                className="primary sb-empty-cta"
                onClick={() => set(true)}
              >
                <Plus size={15} />
                Add first exercise
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="between foot workout-card-foot">
        <button type="button" className="textbtn workout-add-link" onClick={() => set(true)}>
          <Plus size={16} />
          Add exercise
        </button>
        <button type="button" className="textbtn" onClick={planner}>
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
  const todayWeekday = new Date(m.day + "T12:00:00Z").getUTCDay();
  const [day, set] = useState(todayWeekday),
    [add, toggle] = useState(false),
    [target, copy] = useState((todayWeekday + 1) % 7);
  const items = m.week.find((w) => w.day === day)?.items || [];
  const save = (d: number, nextItems: Item[]) =>
    act(() => api("/week/" + d, "PUT", { items: nextItems }), "Weekly plan saved.");

  return (
    <div className="planner-stack sb-enter">
      <section className="card planner-week-card">
        <div className="planner-top-bar">
          <div>
            <p className="eyebrow">
              <i />
              Weekly schedule
            </p>
            <p className="sb-section-sub">
              Pick a weekday to edit your routine. Exercises marked on today’s
              day automatically load on your dashboard.
            </p>
          </div>
        </div>

        <div className="planner-day-strip" role="tablist" aria-label="Weekdays">
          {weekdays.map((x, i) => {
            const count = m.week.find((w) => w.day === i)?.items.length || 0;
            const isToday = i === todayWeekday;
            return (
              <button
                type="button"
                role="tab"
                aria-selected={i === day}
                className={
                  "planner-day-tile " +
                  (i === day ? "is-active " : "") +
                  (isToday ? "is-today " : "") +
                  (count > 0 ? "has-items" : "")
                }
                key={x}
                onClick={() => set(i)}
              >
                <span className="planner-day-name">{x.slice(0, 3)}</span>
                <b className="planner-day-count sb-tabular">
                  {count > 0 ? count : "—"}
                </b>
                {isToday && <small className="planner-today-dot">Today</small>}
              </button>
            );
          })}
        </div>

        <div className="planner-day-header">
          <div className="planner-day-heading">
            <h2>{weekdays[day]}</h2>
            <span className="planner-count-pill sb-tabular">
              {items.length} {items.length === 1 ? "exercise" : "exercises"}
            </span>
          </div>
          <button
            type="button"
            className="primary planner-add-btn"
            onClick={() => toggle(true)}
          >
            <Plus size={16} />
            Add exercise
          </button>
        </div>

        <div className="planner-exercise-list">
          {items.map((i, n) => (
            <div className="planner-exercise-row" key={i.id}>
              <span className="planner-ex-num sb-tabular">
                {String(n + 1).padStart(2, "0")}
              </span>
              <span className="planner-ex-icon" aria-hidden="true">
                <Dumbbell size={17} />
              </span>
              <div className="grow">
                <b>{i.name}</b>
                <small className="sb-tabular">
                  {volume(i)}
                  {i.origin === "custom" ? " · Custom for today" : ""}
                </small>
              </div>
              <button
                type="button"
                title="Add to Today"
                className="secondary planner-send-btn"
                onClick={() =>
                  act(
                    () => api("/today", "POST", { ...i, plannerDay: day }),
                    "Added to Today.",
                  )
                }
              >
                <Sparkles size={14} />
                Add to Today
              </button>
              <button
                type="button"
                className="iconbtn workout-trash-btn"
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
          {!items.length && (
            <div className="planner-rest-card">
              <Calendar size={24} />
              <div>
                <b>Rest day or unscheduled</b>
                <Empty>No exercises scheduled.</Empty>
              </div>
              <button
                type="button"
                className="secondary"
                onClick={() => toggle(true)}
              >
                <Plus size={14} />
                Add movement
              </button>
            </div>
          )}
        </div>

        <div className="planner-copy-bar">
          <div className="planner-copy-meta">
            <Copy size={16} />
            <div>
              <b>Copy {weekdays[day]}’s plan</b>
              <small>Overwrite another weekday with these {items.length} exercises.</small>
            </div>
          </div>
          <div className="planner-copy-controls">
            <label>
              <span>Copy this plan to</span>
              <select value={target} onChange={(e) => copy(+e.target.value)}>
                {weekdays.map((x, i) => (
                  <option key={x} value={i}>
                    {x}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="secondary planner-copy-btn"
              onClick={() => save(target, items)}
            >
              Replace day’s plan
            </button>
          </div>
        </div>
      </section>

      <section className="card planner-history-card">
        <div className="cardtop">
          <div>
            <p className="eyebrow">
              <i />
              Past workouts
            </p>
            <h2>Session history</h2>
          </div>
          <span className="sq">
            <History size={18} />
          </span>
        </div>
        {m.history.length ? (
          <div className="planner-history-list">
            {m.history.map((s) => {
              const done = s.items.filter((i) => i.done).length;
              const total = s.items.length;
              const pct = total ? Math.round((done / total) * 100) : 0;
              return (
                <details key={s.date} className="planner-history-item">
                  <summary>
                    <div className="planner-history-date">
                      <b>{fmt(s.date)}</b>
                      <span className="sb-tabular">
                        {done}/{total} completed
                      </span>
                    </div>
                    <div className="planner-history-bar" aria-hidden="true">
                      <i style={{ width: pct + "%" }} />
                    </div>
                    <ChevronDown size={15} className="diet-accordion-chevron" />
                  </summary>
                  <div className="planner-history-body">
                    {s.items.map((i) => (
                      <p key={i.id} className={i.done ? "is-done" : ""}>
                        <span className="planner-hist-mark">
                          {i.done ? "✓" : "○"}
                        </span>
                        <b>{i.name}</b>
                        <small className="sb-tabular">{volume(i)}</small>
                      </p>
                    ))}
                  </div>
                </details>
              );
            })}
          </div>
        ) : (
          <div className="sb-inline-empty">
            <Empty>Past daily checklists appear here.</Empty>
          </div>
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

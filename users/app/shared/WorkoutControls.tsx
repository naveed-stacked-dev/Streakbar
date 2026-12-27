"use client";
import { useId, useState } from "react";
import { library } from "./exercises";

export const weekdays = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export function ExercisePicker({ initial = "" }: { initial?: string }) {
  const id = useId();
  const [value, setValue] = useState(initial);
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

export function WeekStrip({
  day,
  set,
  todayWeekday,
  workouts,
}: {
  day: number;
  set: (day: number) => void;
  todayWeekday: number;
  workouts: { day: number; items: unknown[] }[];
}) {
  return (
    <div className="planner-day-strip" role="tablist" aria-label="Weekdays">
      {weekdays.map((x, i) => {
        const count = workouts.find((w) => w.day === i)?.items.length || 0;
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
  );
}

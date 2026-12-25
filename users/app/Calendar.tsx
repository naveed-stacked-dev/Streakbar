"use client";
import { useState } from "react";
import { ChevronLeft, ChevronRight, CalendarDays } from "lucide-react";
import { fmt, api } from "./shared/api";
import { Modal, Empty } from "./shared/UI";
import type { Me, Action } from "./shared/types";
export default function Calendar({
  m,
  act,
  full = false,
}: {
  m: Me;
  act: Action;
  full?: boolean;
}) {
  const [month, set] = useState(m.day.slice(0, 7)),
    [selected, pick] = useState("");
  const first = new Date(month + "-01T12:00:00Z"),
    last = new Date(
      Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0),
    ).getUTCDate(),
    pad = (first.getUTCDay() + 6) % 7;
  function shift(n: number) {
    set(
      new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + n, 1, 12))
        .toISOString()
        .slice(0, 7),
    );
  }
  const monthlyVisits = m.visits.filter((v) => v.date.startsWith(month));
  const periods = m.links.flatMap((l) =>
    l.periods
      .filter((p) => p.state === "accepted")
      .map((p) => ({ ...p, gym: l.gymName })),
  );
  return (
    <section className="card calendarCard">
      <div className="cardtop">
        <div>
          <p className="eyebrow">Attendance</p>
          <h2>Visit calendar</h2>
        </div>
        <span className="sq">
          <CalendarDays size={18} />
        </span>
      </div>
      <div className="between">
        <strong className="month">
          {fmt(month + "-01", { month: "long", year: "numeric" })}
        </strong>
        <div className="calnav">
          <button aria-label="Previous month" onClick={() => shift(-1)}>
            <ChevronLeft size={16} />
          </button>
          <button aria-label="Next month" onClick={() => shift(1)}>
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
      <div className="calendar">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <div className="weekday" key={i}>
            {d}
          </div>
        ))}
        {Array.from({ length: pad }, (_, i) => (
          <span key={"pad" + i} />
        ))}
        {Array.from({ length: last }, (_, i) => {
          const day = month + "-" + String(i + 1).padStart(2, "0"),
            visits = m.visits.filter((v) => v.date === day),
            note = m.notes.find((n) => n.date === day)?.state,
            state = visits.some((v) => v.kind === "gym")
              ? "visit"
              : visits.length
                ? "personal"
                : note || "",
            symbol =
              state === "visit"
                ? "✓"
                : state === "personal"
                  ? "P"
                  : state === "rest"
                    ? "–"
                    : state === "leave"
                      ? "L"
                      : "";
          return (
            <div key={day} className="calcell">
              <button
                title={day + " " + (state || "No visit")}
                aria-label={day + " " + (state || "No visit")}
                className={state + (day === m.day ? " current" : "")}
                onClick={() => pick(day)}
              >
                {i + 1}
                {symbol && (
                  <b>
                    {symbol}
                    {visits.length > 0 && note === "leave"
                      ? " L"
                      : visits.length > 0 && note === "rest"
                        ? " –"
                        : ""}
                  </b>
                )}
              </button>
            </div>
          );
        })}
      </div>
      <div className="legend">
        {[
          ["visit", "Attended"],
          ["personal", "Personal"],
          ["rest", "Rest"],
          ["leave", "Leave"],
        ].map(([state, label]) => (
          <span key={state}>
            <i className={"dot " + state} />
            {label}
          </span>
        ))}
      </div>
      {!full && (
        <div className="calSummary">
          <span>
            <strong>{monthlyVisits.length}</strong> visits this month
          </span>
          <span>
            {monthlyVisits.filter((v) => v.kind === "gym").length} gym ·{" "}
            {monthlyVisits.filter((v) => v.kind === "personal").length} personal
          </span>
        </div>
      )}
      {full && (
        <div className="foot">
          <p className="muted">
            Gym and personal visits count once per date in {m.user.zone}. A
            completed day without a visit ends your streak.
          </p>
          {periods.map((p) => (
            <p key={p.id} className="row">
              {p.gym} · {fmt(p.start)} – {fmt(p.end)}
            </p>
          ))}
        </div>
      )}
      {selected && (
        <Modal
          title={fmt(selected, {
            weekday: "long",
            day: "numeric",
            month: "long",
          })}
          close={() => pick("")}
        >
          {m.visits
            .filter((v) => v.date === selected)
            .map((v) => (
              <p className="row" key={v._id}>
                {v.kind === "gym" ? "Gym visit" : "Personal check-in"} ·{" "}
                {v.name}
              </p>
            ))}
          {!m.visits.some((v) => v.date === selected) && (
            <Empty>No visit recorded.</Empty>
          )}
          {periods
            .filter((p) => p.start <= selected && selected <= p.end)
            .map((p) => (
              <p className="muted" key={p.id}>
                {p.gym} · {p.plan} · {fmt(p.start)} – {fmt(p.end)}
              </p>
            ))}
          <p className="eyebrow foot">Day note</p>
          <div className="inline">
            {["rest", "leave", "blank"].map((state) => (
              <button
                key={state}
                className={
                  "chip " +
                  (m.notes.find((n) => n.date === selected)?.state === state
                    ? "active"
                    : "")
                }
                onClick={async () => {
                  if (
                    await act(
                      () => api("/calendar", "PUT", { date: selected, state }),
                      "Day note saved.",
                    )
                  )
                    pick("");
                }}
              >
                {state === "blank" ? "Clear note" : state}
              </button>
            ))}
          </div>
        </Modal>
      )}
    </section>
  );
}

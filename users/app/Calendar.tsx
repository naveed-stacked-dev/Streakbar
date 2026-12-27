"use client";
import { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Check,
  Flame,
  Building2,
  QrCode,
  Info,
  Award,
  RotateCcw,
} from "lucide-react";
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
  const currentMonth = m.day.slice(0, 7);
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
  const gymCount = monthlyVisits.filter((v) => v.kind === "gym").length;
  const personalCount = monthlyVisits.filter(
    (v) => v.kind === "personal",
  ).length;
  const monthlyNotes = m.notes.filter((n) => n.date.startsWith(month));
  const restCount = monthlyNotes.filter((n) => n.state === "rest").length;
  const leaveCount = monthlyNotes.filter((n) => n.state === "leave").length;

  const periods = m.links.flatMap((l) =>
    l.periods
      .filter((p) => p.state === "accepted")
      .map((p) => ({ ...p, gym: l.gymName })),
  );

  const calendarCard = (
    <section className={"card calendarCard " + (full ? "cal-full-card" : "cal-compact-card")}>
      <div className="cardtop">
        <div>
          <p className="eyebrow">
            <i />
            Attendance
          </p>
          <h2>Visit calendar</h2>
        </div>
        <span className="sq cal-head-sq">
          <CalendarDays size={18} />
        </span>
      </div>

      <div className="cal-toolbar">
        <strong className="month">
          {fmt(month + "-01", { month: "long", year: "numeric" })}
        </strong>
        <div className="calnav">
          {month !== currentMonth && (
            <button
              type="button"
              className="cal-today-btn"
              onClick={() => set(currentMonth)}
            >
              <RotateCcw size={12} />
              Today
            </button>
          )}
          <button
            type="button"
            className="cal-arrow-btn"
            aria-label="Previous month"
            onClick={() => shift(-1)}
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            className="cal-arrow-btn"
            aria-label="Next month"
            onClick={() => shift(1)}
          >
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
                type="button"
                title={day + " " + (state || "No visit")}
                aria-label={day + " " + (state || "No visit")}
                className={state + (day === m.day ? " current" : "")}
                onClick={() => pick(day)}
              >
                <span>{i + 1}</span>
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
        {full && (
          <span className="cal-legend-hint">
            Tap any date to add a note
          </span>
        )}
      </div>

      {!full && (
        <div className="calSummary">
          <span>
            <strong className="sb-tabular">{monthlyVisits.length}</strong> visits this month
          </span>
          <span className="cal-summary-split sb-tabular">
            {gymCount} gym · {personalCount} personal
          </span>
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
          <div className="cal-modal-stack">
            <div className="cal-modal-visits">
              <p className="eyebrow">Recorded check-ins</p>
              {m.visits
                .filter((v) => v.date === selected)
                .map((v) => (
                  <div className="cal-visit-item" key={v._id}>
                    <span
                      className={
                        "cal-visit-icon " +
                        (v.kind === "gym" ? "is-gym" : "is-personal")
                      }
                    >
                      {v.kind === "gym" ? (
                        <Building2 size={15} />
                      ) : (
                        <QrCode size={15} />
                      )}
                    </span>
                    <div>
                      <b>
                        {v.kind === "gym" ? "Gym visit" : "Personal check-in"}
                      </b>
                      <small>{v.name}</small>
                    </div>
                    <Check size={16} className="cal-visit-check" />
                  </div>
                ))}
              {!m.visits.some((v) => v.date === selected) && (
                <div className="sb-inline-empty">
                  <Empty>No visit recorded.</Empty>
                </div>
              )}
            </div>

            {periods.some((p) => p.start <= selected && selected <= p.end) && (
              <div className="cal-modal-memberships">
                <p className="eyebrow">Active membership</p>
                {periods
                  .filter((p) => p.start <= selected && selected <= p.end)
                  .map((p) => (
                    <p className="cal-period-pill" key={p.id}>
                      <b>{p.gym}</b> · {p.plan} · {fmt(p.start)} – {fmt(p.end)}
                    </p>
                  ))}
              </div>
            )}

            <div className="cal-modal-notes">
              <p className="eyebrow">Day note</p>
              <div className="cal-note-options">
                {["rest", "leave", "blank"].map((state) => (
                  <button
                    type="button"
                    key={state}
                    className={
                      "chip cal-note-btn " +
                      (m.notes.find((n) => n.date === selected)?.state === state
                        ? "active"
                        : "")
                    }
                    onClick={async () => {
                      if (
                        await act(
                          () =>
                            api("/calendar", "PUT", { date: selected, state }),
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
            </div>
          </div>
        </Modal>
      )}
    </section>
  );

  if (!full) return calendarCard;

  return (
    <div className="cal-page sb-enter">
      <section className="cal-stats-strip" aria-label="Monthly attendance summary">
        <div className="sb-stat-tile is-orange">
          <div className="sb-stat-head">
            <span>Current streak</span>
            <Flame size={16} />
          </div>
          <strong className="sb-tabular">{m.streak.current}d</strong>
          <small>Personal best · {m.streak.best} days</small>
        </div>
        <div className="sb-stat-tile is-ink">
          <div className="sb-stat-head">
            <span>This month</span>
            <CalendarDays size={16} />
          </div>
          <strong className="sb-tabular">{monthlyVisits.length}</strong>
          <small>Total check-ins</small>
        </div>
        <div className="sb-stat-tile">
          <div className="sb-stat-head">
            <span>Gym visits</span>
            <Building2 size={16} />
          </div>
          <strong className="sb-tabular">{gymCount}</strong>
          <small>Verified scans</small>
        </div>
        <div className="sb-stat-tile">
          <div className="sb-stat-head">
            <span>Personal</span>
            <QrCode size={16} />
          </div>
          <strong className="sb-tabular">{personalCount}</strong>
          <small>Home / outdoor</small>
        </div>
      </section>

      <div className="cal-full-layout">
        {calendarCard}
        <div className="cal-side-panel">
          <section className="card cal-guide-card">
            <div className="cal-side-head">
              <span className="sq">
                <Info size={17} />
              </span>
              <h3>How streaks work</h3>
            </div>
            <p className="muted">
              Gym and personal visits count once per date in{" "}
              <b>{m.user.zone}</b>. A completed day without a visit ends your
              streak.
            </p>
            <div className="cal-mini-counts sb-tabular">
              <div>
                <span>Rest days</span>
                <strong>{restCount}</strong>
              </div>
              <div>
                <span>Leave days</span>
                <strong>{leaveCount}</strong>
              </div>
            </div>
          </section>

          <section className="card cal-memberships-card">
            <div className="cal-side-head">
              <span className="sq">
                <Award size={17} />
              </span>
              <h3>Membership windows</h3>
            </div>
            {periods.length ? (
              <div className="cal-period-list">
                {periods.map((p) => (
                  <div key={p.id} className="cal-period-card">
                    <b>{p.gym}</b>
                    <span>{p.plan}</span>
                    <small className="sb-tabular">
                      {fmt(p.start)} – {fmt(p.end)}
                    </small>
                  </div>
                ))}
              </div>
            ) : (
              <div className="sb-inline-empty">
                <Empty>No active gym memberships yet.</Empty>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

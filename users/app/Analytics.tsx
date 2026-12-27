"use client";
import { useState } from "react";
import {
  Activity,
  Award,
  BarChart3,
  Building2,
  CalendarDays,
  CheckCircle2,
  Dumbbell,
  Flame,
  QrCode,
  TrendingUp,
} from "lucide-react";
import { fmt } from "./shared/api";
import type { Me } from "./shared/types";

function shiftIso(iso: string, deltaDays: number) {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

function CompletionRing({ pct }: { pct: number }) {
  const size = 122;
  const stroke = 11;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="an-ring-wrap">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="#fd5200"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(Math.max(pct, 0), 100) / 100)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: "stroke-dashoffset 0.4s cubic-bezier(0.2, 0.8, 0.2, 1)" }}
        />
      </svg>
      <div className="an-ring-center">
        <strong className="sb-tabular">{pct}%</strong>
        <small>completed</small>
      </div>
    </div>
  );
}

export default function Analytics({ m }: { m: Me }) {
  const monthStart = m.day.slice(0, 7) + "-01";
  const allDates = [
    ...m.visits.map((v) => v.date),
    ...m.history.map((s) => s.date),
    m.day,
  ].sort();
  const earliest = allDates[0] || monthStart;

  const [start, setStart] = useState(monthStart);
  const [end, setEnd] = useState(m.day);

  const presets = [
    { label: "7D", from: shiftIso(m.day, -6), to: m.day },
    { label: "30D", from: shiftIso(m.day, -29), to: m.day },
    { label: "This month", from: monthStart, to: m.day },
    { label: "All time", from: earliest, to: m.day },
  ];

  const includes = (date: string) => date >= start && date <= end;
  const visits = m.visits.filter((v) => includes(v.date));
  const sessions = [...m.history, m.session].filter((s) => includes(s.date));
  const workouts = sessions.filter((s) => s.items.length);
  const scheduledExercises = workouts.reduce(
    (sum, s) => sum + s.items.length,
    0,
  );
  const completedExercises = workouts.reduce(
    (sum, s) => sum + s.items.filter((i) => i.done).length,
    0,
  );
  const completionPct = scheduledExercises
    ? Math.round((completedExercises * 100) / scheduledExercises)
    : 0;
  const completedSessions = sessions.filter(
    (s) => s.items.length && s.items.every((i) => i.done),
  ).length;
  const gymVisits = visits.filter((v) => v.kind === "gym").length;
  const personalVisits = visits.filter((v) => v.kind === "personal").length;
  const workoutDaysLogged = workouts.filter((w) =>
    w.items.some((i) => i.done),
  ).length;

  const counts = new Map<string, { gym: number; personal: number }>();
  for (const visit of visits) {
    const row = counts.get(visit.date) || { gym: 0, personal: 0 };
    if (visit.kind === "gym") row.gym++;
    else row.personal++;
    counts.set(visit.date, row);
  }
  const visitRows = [...counts].sort(([a], [b]) => b.localeCompare(a));
  const chartRows = [...visitRows].slice(0, 14).reverse();
  const maxChartCount = Math.max(
    1,
    ...chartRows.map(([, r]) => r.gym + r.personal),
  );

  return (
    <div className="an-page sb-enter">
      {/* Date Filter Bar */}
      <section className="card an-filter-card">
        <div className="an-filter-head">
          <div>
            <p className="eyebrow">
              <i />
              Date window
            </p>
            <h3>Inspect your training momentum</h3>
          </div>
          <div className="an-presets" role="group" aria-label="Quick date ranges">
            {presets.map((p) => {
              const active = start === p.from && end === p.to;
              return (
                <button
                  type="button"
                  key={p.label}
                  className={"an-preset-btn " + (active ? "is-active" : "")}
                  onClick={() => {
                    setStart(p.from);
                    setEnd(p.to);
                  }}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>
        <div className="an-date-grid">
          <label className="field">
            From
            <input
              type="date"
              value={start}
              max={end}
              onChange={(e) => setStart(e.target.value)}
            />
          </label>
          <label className="field">
            Through
            <input
              type="date"
              value={end}
              min={start}
              onChange={(e) => setEnd(e.target.value)}
            />
          </label>
        </div>
      </section>

      {/* 6-KPI Bento Grid */}
      <section className="an-kpi-grid" aria-label="Performance metrics">
        <div className="sb-stat-tile is-orange">
          <div className="sb-stat-head">
            <span>Current visit streak (days)</span>
            <Flame size={16} />
          </div>
          <strong className="sb-tabular">{m.streak.current}</strong>
          <small>Keep checking in daily</small>
        </div>

        <div className="sb-stat-tile is-ink">
          <div className="sb-stat-head">
            <span>All-time best streak (days)</span>
            <Award size={16} />
          </div>
          <strong className="sb-tabular">{m.streak.best}</strong>
          <small>Personal record</small>
        </div>

        <div className="sb-stat-tile">
          <div className="sb-stat-head">
            <span>Completed sessions</span>
            <CheckCircle2 size={16} />
          </div>
          <strong className="sb-tabular">{completedSessions}</strong>
          <small>100% finished checklists</small>
        </div>

        <div className="sb-stat-tile">
          <div className="sb-stat-head">
            <span>Completed exercises</span>
            <Dumbbell size={16} />
          </div>
          <strong className="sb-tabular">{completedExercises}</strong>
          <small>Of {scheduledExercises} scheduled</small>
        </div>

        <div className="sb-stat-tile">
          <div className="sb-stat-head">
            <span>Gym visits</span>
            <Building2 size={16} />
          </div>
          <strong className="sb-tabular">{gymVisits}</strong>
          <small>+{personalVisits} personal check-ins</small>
        </div>

        <div className="sb-stat-tile">
          <div className="sb-stat-head">
            <span>Workout days logged</span>
            <TrendingUp size={16} />
          </div>
          <strong className="sb-tabular">{workoutDaysLogged}</strong>
          <small>Days with ≥1 exercise done</small>
        </div>
      </section>

      {/* Visual Highlight Row: Completion Ring + Workout Activity */}
      <div className="an-charts-grid">
        <section className="an-dark-hero">
          <div>
            <p className="eyebrow an-dark-eyebrow">
              <i />
              Exercise completion
            </p>
            <h2>Execution score</h2>
            <p className="an-dark-sub">
              {scheduledExercises > 0
                ? `${completedExercises} of ${scheduledExercises} exercises completed in this period (${completionPct}%).`
                : "Log exercises in Today or Workouts to see your execution rate."}
            </p>
          </div>
          <CompletionRing pct={completionPct} />
        </section>

        <section className="card an-activity-card">
          <div className="cardtop">
            <div>
              <p className="eyebrow">
                <i />
                Daily checklist log
              </p>
              <h2>Workout activity</h2>
            </div>
            <span className="sq">
              <Activity size={18} />
            </span>
          </div>
          {workouts.length ? (
            <div className="workoutActivity an-activity-list">
              {[...workouts]
                .sort((a, b) => b.date.localeCompare(a.date))
                .map((session) => {
                  const completed = session.items.filter((i) => i.done).length;
                  const total = session.items.length;
                  const pct = Math.round((completed / total) * 100);
                  return (
                    <div className="an-activity-row" key={session.date}>
                      <span className="an-activity-date sb-tabular">
                        {fmt(session.date, { day: "numeric", month: "short" })}
                      </span>
                      <progress
                        aria-label={"Exercises completed on " + session.date}
                        max={total}
                        value={completed}
                      />
                      <b className={"sb-tabular " + (pct === 100 ? "is-full" : "")}>
                        {completed} / {total}
                      </b>
                    </div>
                  );
                })}
            </div>
          ) : (
            <div className="sb-empty-box">
              <span className="sb-empty-icon">
                <Dumbbell size={20} />
              </span>
              <p className="empty">No exercises in this date range.</p>
            </div>
          )}
        </section>
      </div>

      {/* Visits by Date Chart + Table */}
      <section className="card an-visits-card">
        <div className="cardtop">
          <div>
            <p className="eyebrow">
              <i />
              Attendance breakdown
            </p>
            <h2>Visits by date</h2>
          </div>
          <span className="sq">
            <BarChart3 size={18} />
          </span>
        </div>

        {chartRows.length > 0 && (
          <div className="an-bar-chart" aria-hidden="true">
            <div className="an-bar-legend">
              <span>
                <i className="is-gym" /> Gym ({gymVisits})
              </span>
              <span>
                <i className="is-personal" /> Personal ({personalVisits})
              </span>
            </div>
            <div className="an-bars">
              {chartRows.map(([date, row]) => {
                const total = row.gym + row.personal;
                const h = Math.max(14, Math.round((total / maxChartCount) * 100));
                const gymPct = Math.round((row.gym / total) * 100);
                return (
                  <div className="an-bar-col" key={date}>
                    <span className="an-bar-num sb-tabular">{total}</span>
                    <div className="an-bar-track">
                      <div className="an-bar-fill" style={{ height: h + "%" }}>
                        {row.gym > 0 && (
                          <span className="is-gym" style={{ height: gymPct + "%" }} />
                        )}
                        {row.personal > 0 && (
                          <span className="is-personal" style={{ height: 100 - gymPct + "%" }} />
                        )}
                      </div>
                    </div>
                    <small className="sb-tabular">
                      {fmt(date, { day: "numeric", month: "short" })}
                    </small>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {visitRows.length ? (
          <div className="tablewrap an-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>
                    <span className="an-th-inline">
                      <Building2 size={13} /> Gym visits
                    </span>
                  </th>
                  <th>
                    <span className="an-th-inline">
                      <QrCode size={13} /> Personal check-ins
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visitRows.map(([date, row]) => (
                  <tr key={date}>
                    <td className="sb-tabular">
                      <strong>{date}</strong>
                    </td>
                    <td className="sb-tabular">
                      <span className={"an-count-pill " + (row.gym ? "is-gym" : "")}>
                        {row.gym}
                      </span>
                    </td>
                    <td className="sb-tabular">
                      <span
                        className={
                          "an-count-pill " + (row.personal ? "is-personal" : "")
                        }
                      >
                        {row.personal}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="sb-empty-box">
            <span className="sb-empty-icon">
              <CalendarDays size={20} />
            </span>
            <p className="empty">No visits in this date range.</p>
          </div>
        )}
      </section>
    </div>
  );
}

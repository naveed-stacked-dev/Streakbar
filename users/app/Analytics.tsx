"use client";
import { useState } from "react";
import type { Me } from "./shared/types";

export default function Analytics({ m }: { m: Me }) {
  const [start, setStart] = useState(m.day.slice(0, 7) + "-01");
  const [end, setEnd] = useState(m.day);
  const includes = (date: string) => date >= start && date <= end;
  const visits = m.visits.filter((v) => includes(v.date));
  const sessions = [...m.history, m.session].filter((s) => includes(s.date));
  const counts = new Map<string, { gym: number; personal: number }>();
  for (const visit of visits) {
    const row = counts.get(visit.date) || { gym: 0, personal: 0 };
    if (visit.kind === "gym") row.gym++;
    else row.personal++;
    counts.set(visit.date, row);
  }
  return (
    <section className="card">
      <div className="formgrid">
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
      <div className="stats">
        {[
          [
            "Completed sessions",
            sessions.filter(
              (s) => s.items.length && s.items.every((i) => i.done),
            ).length,
          ],
          [
            "Completed exercises",
            sessions.reduce(
              (n, s) => n + s.items.filter((i) => i.done).length,
              0,
            ),
          ],
          ["Current visit streak", m.streak.current],
          ["All-time best streak", m.streak.best],
        ].map(([label, n]) => (
          <div key={label} className="stat">
            <p>{label}</p>
            <strong className="big">{n}</strong>
          </div>
        ))}
      </div>
      <h2>Visits by date</h2>
      {counts.size ? (
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Gym visits</th>
              <th>Personal check-ins</th>
            </tr>
          </thead>
          <tbody>
            {[...counts]
              .sort(([a], [b]) => b.localeCompare(a))
              .map(([date, row]) => (
                <tr key={date}>
                  <td>{date}</td>
                  <td>{row.gym}</td>
                  <td>{row.personal}</td>
                </tr>
              ))}
          </tbody>
        </table>
      ) : (
        <p className="empty">No visits in this date range.</p>
      )}
    </section>
  );
}

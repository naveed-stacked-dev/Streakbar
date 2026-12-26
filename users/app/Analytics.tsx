"use client";
import { useState } from "react";
import type { Me } from "./shared/types";

export default function Analytics({ m }: { m: Me }) {
  const [start, setStart] = useState(m.day.slice(0, 7) + "-01");
  const [end, setEnd] = useState(m.day);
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
          ["Gym visits", visits.filter((v) => v.kind === "gym").length],
          [
            "Workout days logged",
            workouts.filter((w) => w.items.some((i) => i.done)).length,
          ],
          ["Current visit streak (days)", m.streak.current],
          ["All-time best streak (days)", m.streak.best],
        ].map(([label, n]) => (
          <div key={label} className="stat">
            <p>{label}</p>
            <strong className="big">{n}</strong>
          </div>
        ))}
      </div>
      <h2>Workout activity</h2>
      {scheduledExercises > 0 && (
        <p>
          {completedExercises} of {scheduledExercises} exercises completed in
          this period (
          {Math.round((completedExercises * 100) / scheduledExercises)}%).
        </p>
      )}
      {workouts.length ? (
        <div className="workoutActivity">
          {workouts
            .sort((a, b) => b.date.localeCompare(a.date))
            .map((session) => {
              const completed = session.items.filter((i) => i.done).length;
              return (
                <div key={session.date}>
                  <span>{session.date}</span>
                  <progress
                    aria-label={"Exercises completed on " + session.date}
                    max={session.items.length}
                    value={completed}
                  />
                  <b>
                    {completed} / {session.items.length}
                  </b>
                </div>
              );
            })}
        </div>
      ) : (
        <p className="empty">No exercises in this date range.</p>
      )}
      <h2 className="foot">Visits by date</h2>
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

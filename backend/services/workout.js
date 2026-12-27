const { Day, Workout } = require("../models");
const { randomUUID } = require("node:crypto");
const { eligible } = require("./assignments");
async function schedule(user, weekday, key) {
  if (key === "personal") {
    const week = await Workout.findOne({ user, day: weekday });
    return (week?.items || []).map((x) => ({
      ...x.toObject(),
      entryKey: "personal:" + weekday + ":" + x.id,
    }));
  }
  const assignment = (await eligible(user)).find(
    (a) => a._id === key && a.content.kind === "workout",
  );
  if (!assignment) return null;
  return assignment.content.schedule
    .filter((d) => d.day === weekday)
    .flatMap((d) => d.items)
    .map((x, n) => ({ ...x, entryKey: key + ":" + weekday + ":" + (x.id || n) }));
}
function classify(rows, reference) {
  const used = new Set(rows.map((r) => r.entryKey).filter(Boolean));
  return rows.map((r) => {
    if (r.origin) return r;
    const match = reference.find(
      (x) =>
        !used.has(x.entryKey) &&
        ["name", "sets", "reps", "minutes"].every((k) => x[k] === r[k]),
    );
    if (!match) return { ...r, origin: "custom" };
    used.add(match.entryKey);
    return { ...r, origin: "plan", entryKey: match.entryKey };
  });
}
async function today(user, date) {
  const existing = await Day.findOne({ user, date });
  if (existing) {
    if (!existing.items.some((i) => !i.origin)) return existing;
    const weekday = new Date(date + "T12:00Z").getUTCDay();
    const reference = await schedule(
      user,
      weekday,
      existing.source || "personal",
    );
    if (!reference) return existing;
    // Old sessions have no provenance. Match each prescription at most once.
    const items = classify(existing.items.toObject(), reference);
    const updated = await Day.findOneAndUpdate(
      { _id: existing.id, updatedAt: existing.updatedAt },
      { $set: { items } },
      { new: true },
    );
    return updated || today(user, date);
  }
  const day = new Date(date + "T12:00:00Z").getUTCDay();
  const plan = await schedule(user, day, "personal");
  const key = { user, date },
    items = plan.map((x) => ({
      ...x,
      origin: "plan",
      id: randomUUID(),
      done: false,
    }));
  try {
    const session = await Day.findOneAndUpdate(
      key,
      { $setOnInsert: { ...key, items } },
      { upsert: true, new: true },
    );
    return session;
  } catch (e) {
    if (e.code === 11000) return Day.findOne(key);
    throw e;
  }
}
async function activeToday(user, date) {
  const session = await today(user, date);
  if (!session.source || session.source === "personal") return session;

  if ((await eligible(user)).some((a) => a._id === session.source))
    return session;
  const banks = {
    ...session.banks,
    [session.source]: session.items
      .toObject()
      .filter((i) => i.origin !== "custom"),
  };
  const fallback = await Day.findOneAndUpdate(
    { _id: session.id, updatedAt: session.updatedAt },
    {
      $set: {
        source: "personal",
        items: [
          ...(banks.personal || []),
          ...session.items.toObject().filter((i) => i.origin === "custom"),
        ],
        banks,
      },
    },
    { new: true },
  );
  return fallback || activeToday(user, date);
}
module.exports = { today, activeToday, schedule, classify };

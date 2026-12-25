const { Link, User, Gym, Visit } = require("../models");
const { status, localDate, offset } = require("../services/time");
const { fail } = require("../middleware/auth");
const { randomUUID } = require("node:crypto");
const event = (actor, action) => ({ actor, action, at: new Date() });
async function enroll(g, actor, b) {
  const user = await User.findOne({ memberId: b.memberId });
  if (!user) fail(404, "Member ID was not found.");
  if (!g.plans.includes(b.plan) || b.start > b.end)
    fail(400, "Choose an available plan and a valid date range.");
  const key = { gym: g.id, user: user.id };
  try {
    await Link.updateOne(key, { $setOnInsert: key }, { upsert: true });
  } catch (e) {
    if (e.code !== 11000) throw e;
  }
  const period = {
    id: randomUUID(),
    state: "pending",
    plan: b.plan,
    start: b.start,
    end: b.end,
    details: b.details,
  };
  const row = await Link.findOneAndUpdate(
    {
      ...key,
      periods: {
        $not: {
          $elemMatch: {
            state: { $in: ["pending", "accepted"] },
            start: { $lte: b.end },
            end: { $gte: b.start },
          },
        },
      },
    },
    { $push: { periods: period, audit: event(actor, "Enrollment requested") } },
    { new: true },
  );
  if (!row) {
    const old = await Link.findOne(key);
    if (
      old.periods.some(
        (p) =>
          ["pending", "accepted"].includes(p.state) &&
          p.start === b.start &&
          p.end === b.end &&
          p.plan === b.plan,
      )
    )
      return;
    fail(409, "These dates overlap an existing subscription or request.");
  }
}
async function decide(user, id, state) {
  const row = await Link.findOneAndUpdate(
    { user, periods: { $elemMatch: { id, state: "pending" } } },
    {
      $set: { "periods.$.state": state },
      $push: { audit: event(user, "Enrollment " + state) },
    },
  );
  if (
    !row &&
    !(await Link.exists({ user, periods: { $elemMatch: { id, state } } }))
  )
    fail(409, "This request is no longer pending.");
}
async function records(query) {
  const links = await Link.find(query).lean(),
    gyms = await Gym.find({ _id: { $in: links.map((l) => l.gym) } }).lean(),
    users = await User.find({ _id: { $in: links.map((l) => l.user) } }).lean();
  return links.map((l) => {
    const gym = gyms.find((g) => g._id === l.gym),
      u = users.find((u) => u._id === l.user),
      today = localDate(new Date(), gym.zone);
    return {
      ...l,
      gymName: gym.name,
      zone: gym.zone,
      name: u.name,
      memberId: u.memberId,
      periods: l.periods.map((p) => ({
        ...p,
        status: status(p, today),
        daysRemaining: ["active", "upcoming"].includes(status(p, today))
          ? Math.round(
              (Date.parse(p.end) -
                Date.parse(today > p.start ? today : p.start)) /
                86400000,
            ) + 1
          : 0,
      })),
    };
  });
}
async function metrics(g, start, end) {
  const rows = await records({ gym: g.id }),
    visits = await Visit.find({
      kind: "gym",
      place: g.id,
      date: { $gte: start, $lte: end },
    })
      .sort({ at: -1 })
      .lean();
  const day = localDate(new Date(), g.zone),
    periods = rows.flatMap((r) =>
      r.periods.map((p) => ({ ...p, name: r.name, memberId: r.memberId })),
    );
  return {
    active: periods.filter((p) => p.status === "active").length,
    visits: visits.length,
    byDay: visits.reduce((a, v) => ((a[v.date] = (a[v.date] || 0) + 1), a), {}),
    expiries: periods.filter(
      (p) => p.status === "active" && p.end <= offset(day, 30),
    ),
    rows,
    attendance: visits.map((v) => ({
      ...v,
      member: rows.find((r) => r.user === v.user)?.name,
    })),
  };
}
async function checkin(user, place, kind, actor, reason) {
  const at = new Date(),
    date = localDate(at, place.zone);
  if (
    kind === "gym" &&
    (place.status !== "approved" ||
      !(await Link.exists({
        user,
        gym: place.id,
        periods: {
          $elemMatch: {
            state: "accepted",
            start: { $lte: date },
            end: { $gte: date },
          },
        },
      })))
  )
    fail(
      403,
      "An active membership at this gym is required. Contact reception.",
    );
  const key = { user, place: place.id, date };
  const data = {
    ...key,
    kind,
    at,
    zone: place.zone,
    name: place.name,
    actor,
    reason,
  };
  try {
    return await Visit.findOneAndUpdate(
      key,
      { $setOnInsert: data },
      { upsert: true, new: true },
    );
  } catch (e) {
    if (e.code === 11000) return Visit.findOne(key);
    throw e;
  }
}
module.exports = { event, enroll, decide, records, metrics, checkin };

const accounts = require("../services/accounts");
const { Link, Gym, Visit } = require("../models");
const { status, localDate, offset } = require("../services/time");
const { fail } = require("../middleware/auth");
const { createHash, randomUUID } = require("node:crypto");
const event = (actor, action) => ({ actor, action, at: new Date() });
const { notify, deskNotice } = require("../services/notices");
async function enroll(g, actor, b) {
  const existing = b.gymMemberId
    ? await Link.findOne({ gym: g.id, gymMemberId: b.gymMemberId })
    : null;
  if (b.gymMemberId && !existing)
    fail(404, "Gym member ID was not found at this gym.");
  const manual = b.manual === true || existing?.manual === true;
  let userId = existing?.user;
  if (!userId && manual) {
    const identity = [
      g.id,
      b.fullName.trim().replace(/\s+/g, " ").toLowerCase(),
      b.phone.replace(/\D/g, ""),
    ];
    userId =
      "walk-in-" +
      createHash("sha256").update(JSON.stringify(identity)).digest("hex");
  }
  if (!userId) {
    const user = await accounts.lookup({ memberId: b.userId });
    if (!user) fail(404, "Global user ID was not found.");
    userId = user.id;
  }
  const plan = g.offers.find((p) => p.id === b.planId && !p.archived);
  if (!plan) fail(400, "Select an active membership plan.");
  b.plan = plan.name;
  b.end = require("../services/plans").expiry(
    b.start,
    plan.duration,
    plan.unit,
  );
  const key = { gym: g.id, user: userId };
  let membership = existing || (await Link.findOne(key));
  if (!membership) {
    try {
      membership = await Link.findOneAndUpdate(
        key,
        { $setOnInsert: { ...key, manual } },
        { upsert: true, new: true },
      );
    } catch (error) {
      if (error.code !== 11000) throw error;
      membership = await Link.findOne(key).orFail();
    }
  }
  if (!membership.gymMemberId) await ensureMemberId(membership, g);
  const period = {
    id: randomUUID(),
    state: manual ? "accepted" : "pending",
    plan: b.plan,
    start: b.start,
    end: b.end,
    details: b.details,
    fullName: b.fullName,
    phone: b.phone,
    address: b.address,
    planId: plan.id,
    price: plan.price,
    currency: plan.currency,
    duration: plan.duration,
    unit: plan.unit,
  };
  const row = await Link.findOneAndUpdate(
    {
      ...key,
      ...(!existing ? { "periods.0": { $exists: false } } : {}),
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
    {
      $push: {
        periods: period,
        audit: event(
          actor,
          manual ? "Manual enrollment recorded" : "Enrollment requested",
        ),
      },
    },
    { new: true },
  );
  const saved = row
    ? period
    : (await Link.findOne(key))?.periods.find(
        (p) =>
          ["pending", "accepted"].includes(p.state) &&
          p.start === period.start &&
          p.end === period.end &&
          p.planId === period.planId,
      );
  if (!saved && !existing)
    fail(409, "Already enrolled at this gym. Use the gym member ID to renew.");
  if (!saved)
    fail(409, "These dates overlap an existing subscription or request.");
  if (!manual)
    await notify(
      userId,
      g.id,
      "user",
      saved.id,
      "Enrollment request",
      g.name + " · " + saved.plan,
      "My gym",
      "enrollment",
    );
  return {
    gymMemberId: membership.gymMemberId,
    id: saved.id,
    start: saved.start,
    end: saved.end,
  };
}
async function decide(user, id, state) {
  const query = { user, periods: { $elemMatch: { id, state } } };
  const pending = await Link.findOneAndUpdate(
    { user, periods: { $elemMatch: { id, state: "pending" } } },
    {
      $set: { "periods.$.state": state },
      $push: { audit: event(user, "Enrollment " + state) },
    },
  );
  const link = pending || (await Link.findOne(query));
  if (!link) fail(409, "This request is no longer pending.");
  const gym = await Gym.findById(link.gym);
  if (state === "accepted") {
    if (!link.gymMemberId) await ensureMemberId(link, gym);
    const period = link.periods.find((p) => p.id === id);
    const renewal = link.periods.some(
      (p) => p.state === "accepted" && p.end < period.start,
    );
    await notify(
      user,
      gym.id,
      "user",
      id + state,
      renewal ? "Membership renewal" : "Membership activated",
      gym.name,
      "My gym",
      "activation",
    );
  }
  await deskNotice(
    gym,
    id + state,
    "Enrollment " + state,
    gym.name + " · " + id,
    "Members",
    "enrollment",
  );
}
async function ensureMemberId(link, gym) {
  const prefix =
    gym.name
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 20) || "GYM";
  for (let attempt = 0; attempt < 12; attempt++) {
    try {
      await Link.updateOne(
        { _id: link.id, gymMemberId: null },
        {
          $set: {
            gymMemberId:
              prefix + "-" + require("node:crypto").randomInt(100000, 1000000),
          },
        },
      );
      link.gymMemberId = (
        await Link.findById(link.id).select("gymMemberId").orFail()
      ).gymMemberId;
      break;
    } catch (e) {
      if (e.code !== 11000 || attempt === 11) throw e;
    }
  }
}
async function records(query) {
  const links = await Link.find(query).lean(),
    gyms = await Gym.find({ _id: { $in: links.map((l) => l.gym) } }).lean(),
    users = await accounts.list({ _id: { $in: links.map((l) => l.user) } }, "name memberId email phone city");
  return links.map((l) => {
    const gym = gyms.find((g) => g._id === l.gym),
      u = users.find((u) => u._id === l.user),
      today = localDate(new Date(), gym.zone);
    return {
      ...l,
      gymName: gym.name,
      zone: gym.zone,
      city: u?.city,
      name: u?.name || l.periods.at(-1)?.fullName,
      memberId: u?.memberId,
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
  const membership =
    kind === "gym" && place.status === "approved"
      ? await Link.exists({
          user,
          gym: place.id,
          periods: {
            $elemMatch: {
              state: "accepted",
              start: { $lte: date },
              end: { $gte: date },
            },
          },
        })
      : null;
  if (kind === "gym" && !membership)
    fail(
      403,
      "An active membership at this gym is required. Contact reception.",
    );
  const key = { user, place: place.id, date };
  const data = {
    ...key,
    ...(membership && { membership: membership._id }),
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
module.exports = {
  ensureMemberId,
  event,
  enroll,
  decide,
  records,
  metrics,
  checkin,
};

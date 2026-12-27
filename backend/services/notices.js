const { Notice, Gym, Link } = require("../models");
const { localDate, offset } = require("./time");
function expiry(at) {
  const d = new Date(at),
    day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + 1);
  d.setUTCDate(
    Math.min(
      day,
      new Date(
        Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
      ).getUTCDate(),
    ),
  );
  return d;
}
async function notify(
  recipient,
  gym,
  scope,
  eventKey,
  title,
  message,
  destination,
  type,
  at = new Date(),
) {
  const key = { recipient, eventKey, scope };
  try {
    await Notice.updateOne(
      key,
      {
        $setOnInsert: {
          ...key,
          gym,
          title,
          message,
          destination,
          type,
          createdAt: at,
          expires: expiry(at),
        },
      },
      { upsert: true, timestamps: false },
    );
  } catch (e) {
    if (e.code !== 11000) throw e;
  }
}
async function deskNotice(g, key, title, message, destination, type) {
  await Promise.all(
    g.staff
      .filter((s) => canSeeMembershipNotices(g, s.user))
      .map((s) =>
        notify(
          s.user,
          g.id,
          "gym",
          key,
          title,
          message,
          ["owner", "receptionist"].includes(s.role) ? destination : "Reports",
          type,
        ),
      ),
  );
}
function canSeeMembershipNotices(g, user) {
  return require("./reporting").rights(g, user).includes("roster");
}
function expiring(link, gym, at = new Date()) {
  const day = localDate(at, gym.zone);
  return link.periods.filter(
    (p) =>
      p.state === "accepted" &&
      p.start <= day &&
      p.end >= day &&
      p.end <= offset(day, 7),
  );
}
function expiryMessage(gym, period) {
  return gym.name + " · " + period.plan + " ends " + period.end;
}
function memberExpiry(user, gym, period) {
  return notify(
    user,
    gym.id,
    "user",
    "expiry-" + period.id,
    "Upcoming expiry",
    expiryMessage(gym, period),
    "My gym",
    "expiry",
  );
}
async function reminders(user, gym) {
  for await (const link of Link.find(
    gym ? { gym: gym.id } : { user },
  ).cursor()) {
    const place = gym || (await Gym.findById(link.gym));
    if (!place) continue;
    for (const p of expiring(link, place)) {
      if (!gym) await memberExpiry(user, place, p);
      else
        await notify(
          user,
          place.id,
          "gym",
          "expiry-" + p.id,
          "Upcoming expiry",
          expiryMessage(place, p),
          ["owner", "receptionist"].includes(
            place.staff.find((s) => s.user === user)?.role,
          )
            ? "Members"
            : "Reports",
          "expiry",
        );
    }
  }
}
async function scheduleExpiries() {
  const at = new Date(),
    utc = localDate(at, "UTC"),
    gyms = new Map();
  const query = {
    periods: {
      $elemMatch: {
        state: "accepted",
        end: { $gte: offset(utc, -1), $lte: offset(utc, 8) },
      },
    },
  };
  for await (const link of Link.find(query).cursor()) {
    if (!gyms.has(link.gym)) gyms.set(link.gym, await Gym.findById(link.gym));
    const gym = gyms.get(link.gym);
    if (!gym) continue;
    for (const p of expiring(link, gym, at)) {
      if (!link.manual) await memberExpiry(link.user, gym, p);
      await deskNotice(
        gym,
        "expiry-" + p.id,
        "Upcoming expiry",
        expiryMessage(gym, p),
        "Members",
        "expiry",
      );
    }
  }
}
module.exports = {
  canSeeMembershipNotices,
  notify,
  deskNotice,
  expiry,
  reminders,
  scheduleExpiries,
};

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
      .filter((s) => ["owner", "receptionist"].includes(s.role))
      .map((s) =>
        notify(s.user, g.id, "gym", key, title, message, destination, type),
      ),
  );
}
async function reminders(user, g) {
  const links = await Link.find(g ? { gym: g.id } : { user });
  for (const l of links) {
    const gym = g || (await Gym.findById(l.gym));
    if (!gym) continue;
    const day = localDate(new Date(), gym.zone);
    for (const p of l.periods.filter(
      (p) =>
        p.state === "accepted" &&
        p.start <= day &&
        p.end >= day &&
        p.end <= offset(day, 7),
    )) {
      const key = "expiry-" + p.id,
        msg = gym.name + " � " + p.plan + " ends " + p.end;
      if (g)
        await notify(
          user,
          g.id,
          "gym",
          key,
          "Upcoming expiry",
          msg,
          "Members",
          "expiry",
        );
      else
        await notify(
          user,
          gym.id,
          "user",
          key,
          "Upcoming expiry",
          msg,
          "My gym",
          "expiry",
        );
    }
  }
}
module.exports = { notify, deskNotice, expiry, reminders };

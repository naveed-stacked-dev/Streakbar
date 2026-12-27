const { Assignment, Gym, Link } = require("../models");
const { localDate } = require("./time");
async function eligible(user) {
  const records = await Assignment.find({ user, revokedAt: null })
      .sort({ effective: -1, createdAt: -1 })
      .lean(),
    gyms = await Gym.find({ _id: { $in: records.map((a) => a.gym) } }),
    links = await Link.find({ user }),
    seen = new Set();
  return records.filter((a) => {
    const g = gyms.find((g) => g.id === a.gym);
    if (!g) return false;
    const d = localDate(new Date(), g.zone),
      key = g.id + a.content.kind;
    if (
      a.effective > d ||
      seen.has(key) ||
      !links.some(
        (l) =>
          l.gym === g.id &&
          l.periods.some(
            (p) => p.state === "accepted" && p.start <= d && d <= p.end,
          ),
      )
    )
      return false;
    seen.add(key);
    a.gymName = g.name;
    return true;
  });
}

module.exports = { eligible };

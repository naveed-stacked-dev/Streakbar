const { Day, Week } = require("../models");
const { randomUUID } = require("node:crypto");
async function today(user, date) {
  const existing=await Day.findOne({user,date});
  if(existing)return existing;
  const day = new Date(date + "T12:00:00Z").getUTCDay();
  const plan = await Week.findOne({ user, day });
  const key = { user, date },
    items = (plan?.items || []).map((x) => ({
      ...x.toObject(),
      entryKey: "personal:" + day + ":" + x.id,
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
  const { eligible } = require("./assignments");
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
module.exports = { today, activeToday };

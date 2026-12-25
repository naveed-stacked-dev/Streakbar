const { Day, Week } = require("../models");
const { randomUUID } = require("node:crypto");
async function today(user, date) {
  const day = new Date(date + "T12:00:00Z").getUTCDay();
  const plan = await Week.findOne({ user, day });
  const key = { user, date },
    items = (plan?.items || []).map((x) => ({
      ...x.toObject(),
      id: randomUUID(),
      done: false,
    }));
  try {
    return await Day.findOneAndUpdate(
      key,
      { $setOnInsert: { ...key, items } },
      { upsert: true, new: true },
    );
  } catch (e) {
    if (e.code === 11000) return Day.findOne(key);
    throw e;
  }
}
module.exports = { today };

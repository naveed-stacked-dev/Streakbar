require("dotenv").config();
const mongoose = require("mongoose"),
  { MemberAccount, Link, Gym, Visit } = require("../models"),
  { ensureMemberId } = require("../controllers/membership");
async function run() {
  await require("../services/connect")(
    process.env.MONGO_URI || "mongodb://127.0.0.1:27017/streakbar",
  );
  const { withUserId, userIdPattern } = require("../services/identity");
  let users = 0;
  for await (const account of MemberAccount.find().select("name memberId").cursor()) {
    if (userIdPattern.test(account.memberId)) continue;
    const result = await withUserId(account.name, memberId =>
      MemberAccount.collection.updateOne({ _id: account.id, memberId: account.memberId ?? null }, { $set: { memberId } }));
    users += result.modifiedCount;
  }
  console.log("Assigned global user IDs to " + users + " accounts.");
  let count = 0;
  for await (const link of Link.find({
    gymMemberId: null,
  }).cursor()) {
    const gym = await Gym.findById(link.gym);
    if (!gym) throw Error("Gym missing for link " + link.id);
    await ensureMemberId(link, gym);
    count++;
  }
  let visits = 0;
  for await (const link of Link.find().select("user gym").cursor()) {
    const result = await Visit.updateMany(
      { user: link.user, place: link.gym, kind: "gym", membership: null },
      { $set: { membership: link.id } },
      { timestamps: false },
    );
    visits += result.modifiedCount;
  }
  console.log("Linked " + visits + " gym visits to their memberships.");
  console.log("Assigned gym member IDs to " + count + " linked accounts.");
}
run()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());

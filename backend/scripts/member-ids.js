require("dotenv").config();
const mongoose = require("mongoose"),
  { AccountKey, Link, Gym, Visit } = require("../models"),
  { ensureMemberId } = require("../controllers/membership");
async function run() {
  await mongoose.connect(
    process.env.MONGO_URI || "mongodb://127.0.0.1:27017/streakbar",
  );
  await require("../services/accountMigration").migrateAccounts();
  const { models } = require("../services/accounts");
  const { withUserId, userIdPattern } = require("../services/identity");
  let users = 0;
  for await (const key of AccountKey.find().cursor()) {
    const Model = models[key.kind];
    const account = await Model.findById(key.id).select("name memberId");
    if (!account) throw Error("Account missing for identity " + key.id);
    let code = key.memberId;
    if (!userIdPattern.test(code)) {
      const updated = await withUserId(account.name, memberId =>
        AccountKey.findOneAndUpdate({ _id: key.id, memberId: code ?? null }, { $set: { memberId } }, { new: true }));
      code = (updated || await AccountKey.findById(key.id)).memberId;
    }
    if (account.memberId !== code) {
      await Model.collection.updateOne({ _id: key.id }, { $set: { memberId: code } });
      users++;
    }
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

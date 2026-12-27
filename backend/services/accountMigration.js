const mongoose = require("mongoose");
const { AccountKey, Gym, RefreshSession } = require("../models");
const accounts = require("./accounts");
const { withUserId } = require("./identity");

async function migrateAccounts() {
  // Legacy "users" stays available for backup during the cutover. Only the
  // three new account collections serve requests after migration.
  const counts = { member: 0, gym: 0, admin: 0 };
  await Promise.all(
    [AccountKey, ...Object.values(accounts.models)].map((Model) =>
      Model.init(),
    ),
  );
  for await (const key of AccountKey.find({ pending: { $exists: true } })
    .select("+pending")
    .cursor())
    await accounts.finish(key);
  const db = mongoose.connection.db;
  const migrations = db.collection("migrations");
  const migration = { _id: "split-accounts-v1" };
  if (await migrations.findOne(migration)) return counts;
  const legacy = db.collection("users");
  for await (const row of legacy.find()) {
    if (await AccountKey.exists({ _id: row._id, email: row.email })) continue;
    let kind = "member";
    if (row.admin === true) kind = "admin";
    else if (
      (await Gym.exists({
        $or: [{ "staff.user": row._id }, { "invites.user": row._id }],
      })) ||
      (await RefreshSession.exists({ user: row._id, portal: "gym" }))
    )
      kind = "gym";
    try {
      if (row.memberId) await accounts.create(row, kind);
      else await withUserId(row.name, memberId => accounts.create({ ...row, memberId }, kind));
      counts[kind]++;
    } catch (error) {
      // Another API instance can migrate the same source row at startup.
      if (
        error.code !== 11000 ||
        !(await AccountKey.exists({ _id: row._id, email: row.email }))
      )
        throw error;
      await accounts.lookup({ _id: row._id });
    }
  }
  await migrations.updateOne(
    migration,
    { $setOnInsert: { completedAt: new Date() } },
    { upsert: true },
  );
  return counts;
}
module.exports = { migrateAccounts };

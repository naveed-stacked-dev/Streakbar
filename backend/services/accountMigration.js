const mongoose = require("mongoose");
const { randomUUID } = require("node:crypto");
const { models } = require("./accounts");
const { withUserId } = require("./identity");

const migration = { _id: "independent-portals-v2" };
const sources = {
  member: "memberaccounts",
  gym: "gymaccounts",
  admin: "adminaccounts",
};
const memberData = [
  "links",
  "assignments",
  "visits",
  "diets",
  "workouts",
  "notes",
  "locations",
];

async function hasMemberData(db, user) {
  for (const name of memberData) {
    if (await db.collection(name).findOne({ user })) return true;
  }
  return Boolean(
    (await db
      .collection("days")
      .findOne({ user, "items.0": { $exists: true } })) ||
    (await db
      .collection("templates")
      .findOne({ user, gym: { $exists: false } })),
  );
}

// A secondary account receives a fresh ID and must set its own password by email.
async function secondary(db, Model, source) {
  const { email, name, city, zone } = source;
  // Resume only a record created by this migration, never an email match.
  const progress = db.collection("migrations");
  const id = "portal-copy:" + Model.modelName + ":" + source._id;
  await progress.updateOne({ _id: id }, { $setOnInsert: { target: randomUUID() } }, { upsert: true });
  const { target } = await progress.findOne({ _id: id });
  if (await Model.exists({ _id: target })) return target;
  const doc = await withUserId(name, (memberId) =>
    Model.create({
      _id: target,
      email,
      name,
      city,
      zone,
      memberId,
      requiresSetup: true,
    }),
  );
  return doc.id;
}

async function separateRoles(db, row, portal, googleUid) {
  const user = row._id;
  const profiles = db.collection("gymprofiles");
  if (
    portal !== "gym" &&
    (await profiles.findOne({
      $or: [{ "staff.user": user }, { "invites.user": user }],
    }))
  ) {
    const gymId = await secondary(db, models.gym, row);
    for (const [name, field] of [
      ["links", "trainer"],
      ["diets", "author"],
      ["gymphotouploads", "owner"],
    ])
      await db
        .collection(name)
        .updateMany({ [field]: user }, { $set: { [field]: gymId } });
    await db
      .collection("notices")
      .updateMany(
        { recipient: user, scope: "gym" },
        { $set: { recipient: gymId } },
      );
    await db
      .collection("templates")
      .updateMany({ user, gym: { $exists: true } }, { $set: { user: gymId } });
    for (const field of ["staff", "invites"])
      await profiles.updateMany(
        { [field + ".user"]: user },
        { $set: { [field + ".$[entry].user"]: gymId } },
        { arrayFilters: [{ "entry.user": user }] },
      );
  }
  if (portal !== "users" && (googleUid || (await hasMemberData(db, user)) ||
      await db.collection("migrations").findOne({ _id: "portal-copy:MemberAccount:" + user }))) {
    const member = await secondary(db, models.users, row);
    if (googleUid)
      await models.users.updateOne({ _id: member }, { $set: { googleUid } });
    for (const name of [...memberData, "days", "locationpermissions"])
      await db
        .collection(name)
        .updateMany({ user }, { $set: { user: member } });
    await db
      .collection("templates")
      .updateMany(
        { user, gym: { $exists: false } },
        { $set: { user: member } },
      );
    await db
      .collection("notices")
      .updateMany(
        { recipient: user, scope: "user" },
        { $set: { recipient: member } },
      );
  }
}

async function migrateAccounts() {
  const db = mongoose.connection.db;
  const migrations = db.collection("migrations");
  if (await migrations.findOne(migration)) {
    await migrations.deleteMany({ _id: /^portal-copy:/ });
    return { alreadyMigrated: true };
  }
  const names = new Set(
    (await db.listCollections({}, { nameOnly: true }).toArray()).map(
      (c) => c.name,
    ),
  );
  // Rename before building indexes. Never overwrite a destination on retry.
  if (
    names.has("users") &&
    !names.has("legacy_users") &&
    !(await migrations.findOne({ _id: "portal-targets" }))
  )
    await db.collection("users").rename("legacy_users");
  if (
    names.has("gyms") &&
    !names.has("gymprofiles") &&
    !(await migrations.findOne({ _id: "portal-targets" }))
  )
    await db.collection("gyms").rename("gymprofiles");
  await migrations.updateOne(
    { _id: "portal-targets" },
    { $set: { ready: true } },
    { upsert: true },
  );
  for (const Model of Object.values(models)) await Model.createIndexes();
  const keys = db.collection(
    names.has("legacy_accountkeys") ? "legacy_accountkeys" : "accountkeys",
  );
  const counts = { users: 0, gym: 0, admin: 0 };
  async function copy(row, kind, key) {
    const portal = kind === "member" ? "users" : kind;
    const Model = models[portal];
    const {
      admin,
      googleUid,
      resetPortal,
      resetDigest,
      resetExpires,
      ...fields
    } = row;
    const uid = key?.googleUid || googleUid;
    if (portal === "users" && uid) fields.googleUid = uid;
    if (portal === "admin") fields.admin = true;
    if (portal === "gym" && !fields.password) fields.requiresSetup = true;
    if (resetPortal === portal && resetDigest && resetExpires)
      Object.assign(fields, { resetPortal, resetDigest, resetExpires });
    fields.email = fields.email.trim().toLowerCase();
    const save = (memberId) =>
      Model.collection.updateOne(
        { _id: fields._id, email: fields.email },
        { $setOnInsert: { ...fields, memberId } },
        { upsert: true },
      );
    if (fields.memberId) await save(fields.memberId);
    else await withUserId(fields.name, save);
    await separateRoles(db, fields, portal, uid);
    counts[portal]++;
  }
  // The latest split records take precedence over the pre-split snapshot.
  for (const [kind, name] of Object.entries(sources)) {
    for await (const row of db.collection(name).find())
      await copy(row, kind, await keys.findOne({ _id: row._id }));
  }
  for await (const key of keys.find()) {
    if (await db.collection(sources[key.kind]).findOne({ _id: key._id }))
      continue;
    if (!key.pending) throw Error("Missing source account for " + key._id);
    await copy(key.pending, key.kind, key);
  }
  for await (const row of db.collection("legacy_users").find()) {
    if (await keys.findOne({ _id: row._id })) continue;
    let copied = false;
    for (const name of Object.values(sources))
      if (await db.collection(name).findOne({ _id: row._id })) copied = true;
    if (copied) continue;
    const staff = await db
      .collection("gymprofiles")
      .findOne({
        $or: [{ "staff.user": row._id }, { "invites.user": row._id }],
      });
    const gymSession = await db
      .collection("refreshsessions")
      .findOne({ user: row._id, portal: "gym" });
    await copy(
      row,
      row.admin ? "admin" : staff || gymSession ? "gym" : "member",
    );
  }
  if (names.has("accountkeys")) {
    // Keep the old data as an offline snapshot without any global unique keys.
    await keys.dropIndexes();
    await keys.rename("legacy_accountkeys");
  }
  await migrations.updateOne(
    migration,
    { $set: { completedAt: new Date(), counts } },
    { upsert: true },
  );
  await migrations.deleteMany({ _id: /^portal-copy:/ });
  return counts;
}
module.exports = { migrateAccounts };

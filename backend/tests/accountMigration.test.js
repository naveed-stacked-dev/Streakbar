const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const { createHash } = require("node:crypto");
const request = require("supertest");
const { authFixture } = require("./authFixture");
const { migrateAccounts } = require("../services/accountMigration");
const accounts = require("../services/accounts");

let f;
before(async () => {
  f = await authFixture();
});
after(async () => {
  await f?.close();
});

test("legacy credentials, sessions, staff references and in-flight resets survive migration and retries", async () => {
  const legacy = mongoose.connection.db.collection("users");
  const password = "Existing passphrase";
  const hash = await bcrypt.hash(password, 4);
  const token = "1".repeat(64);
  const digest = (value) => createHash("sha256").update(value).digest("hex");
  const expires = new Date(Date.now() + 600000);
  for (const [i, id] of [
    "member",
    "owner",
    "invitee",
    "onboarding",
    "admin",
  ].entries()) {
    await legacy.insertOne({
      _id: id,
      name: id,
      city: "Pune",
      zone: "UTC",
      email: id + "@example.test",
      ...(id !== "invitee" ? { memberId: "OLD-00000" + i } : {}),
      password: hash,
      admin: id === "admin",
      ...(id === "member" ? { heightCm: 171, googleUid: "verified-id" } : {}),
      ...(id === "owner"
        ? {
            resetDigest: digest(token),
            resetExpires: expires,
            resetPortal: "gym",
          }
        : {}),
    });
  }
  const club = await f.Gym.create({
    name: "Existing club",
    zone: "UTC",
    staff: [
      { user: "owner", role: "owner" },
      { user: "admin", role: "trainer" },
    ],
    invites: [{ user: "invitee", role: "receptionist" }],
  });
  const session = await f.RefreshSession.create({
    user: "onboarding",
    portal: "gym",
    digest: digest("old-cookie"),
    origin: "",
    expires,
  });
  assert.deepEqual(await migrateAccounts(), { member: 1, gym: 3, admin: 1 });
  assert.equal(await f.MemberAccount.countDocuments(), 1);
  assert.equal(await f.GymAccount.countDocuments(), 3);
  assert.equal(await f.AdminAccount.countDocuments(), 1);
  assert.match((await accounts.lookup({ _id: "invitee" })).memberId, /^INV-\d{6}$/);
  assert.equal(
    await f.AccountKey.countDocuments({ pending: { $exists: true } }),
    0,
  );
  assert.equal(
    (await accounts.lookup({ googleUid: "verified-id" }, "+heightCm")).heightCm,
    171,
  );
  const post = (path, portal) =>
    request(f.app)
      .post("/api/v1/" + path)
      .set("X-Streakbar-Portal", portal);
  const old = await post("session/refresh", "gym")
    .set("Cookie", "sb_refresh_gym=old-cookie")
    .expect(200);
  assert.equal(require("jsonwebtoken").decode(old.body.token).sid, session.id);
  await post("reset-password", "gym")
    .send({ token, password: "Replacement password" })
    .expect(200);
  const changed = await f.GymAccount.findById("owner").select("+password");
  assert.ok(await bcrypt.compare("Replacement password", changed.password));
  await migrateAccounts();
  assert.equal(
    (await f.GymAccount.findById("owner").select("+password")).password,
    changed.password,
  );
  assert.equal((await legacy.findOne({ _id: "owner" })).password, hash);
  const owner = await post("login", "gym")
    .send({ email: changed.email, password: "Replacement password" })
    .expect(200);
  await request(f.app)
    .get("/api/v1/gyms/" + club.id + "/dashboard")
    .set("Authorization", "Bearer " + owner.body.token)
    .expect(200);
  const admin = await post("login", "admin")
    .send({ email: "admin@example.test", password })
    .expect(200);
  await request(f.app)
    .get("/api/v1/admin")
    .set("Authorization", "Bearer " + admin.body.token)
    .expect(200);
  await post("login", "admin")
    .send({ email: "member@example.test", password })
    .expect(403);
});

test("simultaneous signups on different portals reserve exactly one account", async () => {
  const email = "race@example.test";
  const body = {
    email,
    name: "One Person",
    city: "Pune",
    zone: "UTC",
    password: "One password",
  };
  const responses = await Promise.all(
    ["gym", "users"].map((portal) =>
      request(f.app)
        .post("/api/v1/signup")
        .set("X-Streakbar-Portal", portal)
        .send(body),
    ),
  );
  assert.deepEqual(responses.map((r) => r.status).sort(), [201, 409]);
  assert.equal(await f.AccountKey.countDocuments({ email }), 1);
  assert.equal((await accounts.list({ email }, "_id")).length, 1);
});

test("startup finishes a reserved gym signup after an interrupted write", async () => {
  const profile = { _id: "reserved", email: "reserved@example.test", name: "Reserved",
    memberId: "RES-000001", city: "Pune", zone: "UTC" };
  await f.AccountKey.create({ _id: profile._id, kind: "gym", email: profile.email,
    memberId: profile.memberId, pending: profile });
  await migrateAccounts();
  assert.equal((await f.GymAccount.findById(profile._id)).email, profile.email);
  assert.equal(await f.AccountKey.countDocuments({ _id: profile._id, pending: { $exists: true } }), 0);
});

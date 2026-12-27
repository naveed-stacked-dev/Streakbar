const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const request = require("supertest");
const { authFixture } = require("./authFixture");
const { migrateAccounts } = require("../services/accountMigration");
let f;
before(async () => {
  Object.assign(process.env, {
    USER_PORTAL_URL: "http://localhost:3000",
    GYM_PORTAL_URL: "http://localhost:3001",
    ADMIN_PORTAL_URL: "http://localhost:3002",
  });
  f = await authFixture();
});
after(async () => {
  await f?.close();
});
test("upgrade uses latest credentials, preserves memberships and splits dual roles", async () => {
  const db = mongoose.connection.db;
  const hash = await bcrypt.hash("Old password", 4);
  const profile = {
    name: "Existing",
    email: "old@example.test",
    city: "Pune",
    zone: "UTC",
    memberId: "OLD-000001",
    _id: "existing",
  };
  await db.collection("users").insertOne({ ...profile, password: hash });
  await db
    .collection("gymaccounts")
    .insertOne({ ...profile, password: await bcrypt.hash("New password", 4) });
  await db
    .collection("accountkeys")
    .insertOne({ _id: profile._id, kind: "gym", email: profile.email });
  await db
    .collection("accountkeys")
    .createIndex({ email: 1 }, { unique: true });
  await f.Gym.create({
    _id: "club",
    name: "Existing",
    zone: "UTC",
    staff: [{ user: profile._id, role: "owner" }],
  });
  await f.Link.create({
    user: profile._id,
    gym: "club",
    trainer: profile._id,
    gymMemberId: "MEM-001",
  });
  await f.Assignment.create({
    user: profile._id,
    gym: "club",
    template: "plan",
  });
  await db
    .collection("adminaccounts")
    .insertOne({
      ...profile,
      _id: "root",
      email: "root@example.test",
      admin: true,
      password: hash,
    });
  await migrateAccounts();
  assert.ok((await migrateAccounts()).alreadyMigrated);
  const member = await f.MemberAccount.findOne({ email: profile.email }).select(
    "+password +requiresSetup",
  );
  assert.notEqual(member.id, profile._id);
  assert.equal(member.password, undefined);
  assert.equal(member.requiresSetup, true);
  assert.ok(
    await f.Link.exists({
      user: member.id,
      trainer: profile._id,
      gymMemberId: "MEM-001",
    }),
  );
  assert.ok(await f.Assignment.exists({ user: member.id, template: "plan" }));
  assert.ok(await f.Gym.exists({ "staff.user": profile._id }));
  assert.equal(
    await db.listCollections({ name: "accountkeys" }).hasNext(),
    false,
  );
  assert.ok(
    await bcrypt.compare(
      "New password",
      (await f.GymAccount.findById(profile._id).select("+password")).password,
    ),
  );
  assert.ok(await f.AdminAccount.exists({ _id: "root" }));
  const recover = (path, body) => request(f.app).post("/api/v1/" + path)
    .set("X-Streakbar-Portal", "users").send(body);
  await recover("forgot-password", { email: profile.email }).expect(202);
  const mail = await f.message(profile.email, "Reset your StreakBar password");
  const token = new URL(mail.text.match(/https?:\/\/\S+/)[0]).hash.slice(1);
  await recover("reset-password", { token, password: "Independent user password" }).expect(200);
  await recover("login", { email: profile.email, password: "Independent user password" }).expect(200);
  await recover("login", { email: profile.email, password: "New password" }).expect(401);
});

test("same email has independent signup, passwords, sessions, resets and permissions across all portals", async () => {
  const email = "same@example.test";
  const profile = { email, name: "Same Email", city: "Pune", zone: "UTC" };
  const portals = ["users", "gym", "admin"];
  const models = [f.MemberAccount, f.GymAccount, f.AdminAccount];
  assert.deepEqual(
    models.map((m) => m.collection.name),
    ["users", "gyms", "admins"],
  );
  const browser = request.agent(f.app);
  const post = (portal, path, body) =>
    browser
      .post("/api/v1/" + path)
      .set("X-Streakbar-Portal", portal)
      .send(body);
  const login = (portal, password) =>
    post(portal, "login", { email, password });
  const bootstrap = await require("../services/identity").createUser({
    ...profile, email:"bootstrap@example.test", password:"Bootstrap password",
  }, "admin");
  const root = await post("admin", "login", {
    email: bootstrap.email,
    password: "Bootstrap password",
  }).expect(200);
  const register = (portal) => {
    const body = { ...profile, password: portal + " secret password" };
    if (portal === "admin")
      return post(portal, "admin/accounts", body).set(
        "Authorization",
        "Bearer " + root.body.token,
      );
    return post(portal, "signup", body);
  };
  await post("admin", "signup", {
    ...profile,
    password: "Forbidden password",
  }).expect(403);
  await Promise.all(portals.map((p) => register(p).expect(201)));
  const tokens = {},
    links = {},
    ids = new Set();
  await post("gym", "login", { email, password: "gym secret password" })
    .set("Origin", "http://localhost:3000")
    .expect(403);
  for (const [index, p] of portals.entries()) {
    await register(p).expect(409);
    const account = await models[index].findOne({ email }).select("+password");
    ids.add(account.id);
    assert.ok(await bcrypt.compare(p + " secret password", account.password));
    tokens[p] = (await login(p, p + " secret password").expect(200)).body.token;
    for (const other of portals.filter((x) => x !== p)) {
      await login(other, p + " secret password").expect(401);
      await browser
        .get("/api/v1/me")
        .set("X-Streakbar-Portal", other)
        .set("Authorization", "Bearer " + tokens[p])
        .expect(403);
    }
    const start = f.messages.length;
    await post(p, "forgot-password", { email }).expect(202);
    const mail = await f.message(email, "Reset your StreakBar password", start);
    const url = new URL(mail.text.match(/https?:\/\/\S+/)[0]);
    assert.ok(
      mail.text.includes(["User Portal", "Gym Portal", "Admin Portal"][index]),
    );
    assert.equal(url.port, String(3000 + index));
    links[p] = url.hash.slice(1);
  }
  assert.equal(ids.size, 3);
  for (const p of portals) {
    for (const path of ["/admin", "/gyms/club/dashboard", "/templates/mine"]) {
      if (
        path ===
        {
          admin: "/admin",
          gym: "/gyms/club/dashboard",
          users: "/templates/mine",
        }[p]
      )
        continue;
      await browser
        .get("/api/v1" + path)
        .set("Authorization", "Bearer " + tokens[p])
        .expect(403);
    }
  }
  for (const p of portals) {
    const body = { token: links[p], password: p + " replacement password" };
    for (const other of portals.filter((x) => x !== p))
      await post(other, "reset-password", body).expect(400);
    await post(p, "reset-password", body).expect(200);
    await post(p, "reset-password", body).expect(400);
    await post(p, "session/refresh", {}).expect(401);
    await browser
      .get("/api/v1/me")
      .set("Authorization", "Bearer " + tokens[p])
      .expect(401);
    await login(p, p + " secret password").expect(401);
    tokens[p] = (await login(p, body.password).expect(200)).body.token;
    for (const other of portals.filter((x) => x !== p)) {
      await post(other, "session/refresh", {}).expect(200);
      await browser
        .get("/api/v1/me")
        .set("Authorization", "Bearer " + tokens[other])
        .expect(200);
      await login(other, body.password).expect(401);
    }
  }
});

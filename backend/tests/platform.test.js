const { test, before, after } = require("node:test");
const assert = require("node:assert/strict"),
  mongoose = require("mongoose"),
  request = require("supertest");
const { randomUUID } = require("node:crypto");
process.env.JWT_SECRET = randomUUID() + randomUUID();
const app = require("../app"),
  models = require("../models"),
  { localDate, offset, status, streak } = require("../services/time"),
  cache = require("../services/cache");
const { token } = require("../middleware/auth");
let dbName = "streakbar_test_" + randomUUID().replaceAll("-", ""),
  a = {},
  gym,
  other;
const day = localDate(new Date(), "Asia/Kolkata");
function call(role, method, path, b) {
  const r = request(app)
    [method]("/api/v1" + path)
    .set("Authorization", "Bearer " + token(a[role]));
  return b ? r.send(b) : r;
}
before(async () => {
  await mongoose.connect(
    process.env.MONGO_URI || "mongodb://127.0.0.1:27017/streakbar",
    { dbName },
  );
  await Promise.all(Object.values(models).map((m) => m.init()));
  for (const role of [
    "admin",
    "owner",
    "reception",
    "trainer",
    "member",
    "independent",
    "other",
  ])
    a[role] = await models.User.create({
      name: role,
      email: role + "@test.local",
      memberId: randomUUID(),
      zone: "Asia/Kolkata",
      city: "Hyderabad",
      admin: role === "admin",
    });
  const profile = {
    name: "Test club",
    city: "Hyderabad",
    locality: "Hills",
    zone: "Asia/Kolkata",
    address: "Test address",
    hours: "7–9",
    contact: "Desk",
    amenities: ["Strength"],
    plans: ["Monthly"],
  };
  gym = (await call("owner", "post", "/gyms", profile).expect(200)).body._id;
  other = (
    await call("other", "post", "/gyms", {
      ...profile,
      name: "Other club",
    }).expect(200)
  ).body._id;
  await call("admin", "put", "/admin/gyms/" + gym, {
    status: "approved",
  }).expect(200);
  for (const [user, role] of [
    ["reception", "receptionist"],
    ["trainer", "trainer"],
  ]) {
    await call("owner", "post", "/gyms/" + gym + "/staff", {
      email: a[user].email,
      role,
    }).expect(200);
    await call(user, "post", "/gyms/invitations/" + gym, {
      accept: true,
    }).expect(200);
  }
});
after(async () => {
  if (mongoose.connection.name === dbName)
    await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  await cache.redis?.quit();
});
test("gym scope, subscription consent, inclusive renewals, concurrent attendance and trainer visibility", async () => {
  const path = "/gyms/" + gym,
    b = { memberId: a.member.memberId, plan: "Monthly", start: day, end: day };
  await call("owner", "get", "/gyms/" + other + "/dashboard").expect(403);
  await call("reception", "put", path + "/profile", {}).expect(403);
  await call("member", "get", "/admin").expect(403);
  await call("trainer", "get", path + "/dashboard").expect(403);
  const pub = await request(app).get("/api/v1/discovery");
  assert.equal(pub.body.length, 1);
  assert.equal(pub.body[0].staff, undefined);
  await call("reception", "post", path + "/enroll", b).expect(200);
  await call("reception", "post", path + "/enroll", b).expect(200);
  const link = await models.Link.findOne({ gym, user: a.member.id });
  assert.equal(link.periods.length, 1);
  const code = (await call("owner", "post", path + "/qr").expect(200)).body
    .code;
  await call("member", "post", "/scan", { code }).expect(403);
  await call("independent", "post", "/requests/" + link.periods[0].id, {
    state: "accepted",
  }).expect(409);
  for (let i = 0; i < 2; i++)
    await call("member", "post", "/requests/" + link.periods[0].id, {
      state: "accepted",
    }).expect(200);
  await call("reception", "post", path + "/enroll", {
    ...b,
    start: offset(day, -1),
  }).expect(409);
  await call("reception", "post", path + "/enroll", {
    ...b,
    start: offset(day, 1),
    end: offset(day, 30),
  }).expect(200);
  const scans = await Promise.all(
    Array.from({ length: 8 }, () =>
      call("member", "post", "/scan", { code }).expect(200),
    ),
  );
  assert.equal(new Set(scans.map((s) => s.body._id)).size, 1);
  await call("member", "post", "/scan", { code: "invalid" }).expect(410);
  await cache.set("streakbar:scan:" + code, gym, 1);
  await new Promise((r) => setTimeout(r, 1050));
  await call("member", "post", "/scan", { code }).expect(410);
  const location = (
    await call("member", "post", "/locations", {
      name: "Home",
      zone: "Asia/Kolkata",
    })
  ).body;
  await call("independent", "post", "/scan", { code: location.token }).expect(
    410,
  );
  const personal = await call("member", "post", "/scan", {
    code: location.token,
  }).expect(200);
  assert.equal(personal.body.kind, "personal");
  await call("member", "delete", "/locations/" + location._id).expect(200);
  await call("member", "post", "/scan", { code: location.token }).expect(410);
  const dash = (await call("owner", "get", path + "/dashboard")).body;
  assert.equal(dash.visits, 1);
  assert.equal(dash.active, 1);
  await call("member", "put", "/calendar", {
    date: day,
    state: "leave",
  }).expect(200);
  const me = (await call("member", "get", "/me")).body;
  assert.equal(me.visits.length, 2);
  assert.equal(me.notes[0].state, "leave");
  assert.equal(me.streak.current, 1);
  const diet = {
    user: a.member.id,
    effective: day,
    meals: [{ name: "Lunch", portion: "One bowl" }],
    notes: "published note",
    published: true,
  };
  await call("trainer", "post", path + "/diets", diet).expect(403);
  await call("owner", "put", path + "/assignment", {
    user: a.member.id,
    trainer: a.trainer.id,
  }).expect(200);
  await call("trainer", "post", path + "/diets", diet).expect(200);
  await call("trainer", "post", path + "/diets", {
    ...diet,
    published: false,
    notes: "new draft",
  }).expect(200);
  const member = (await call("member", "get", "/me")).body;
  assert.equal(member.diets.length, 1);
  assert.equal(member.diets[0].notes, "published note");
  assert.equal((await call("independent", "get", "/me")).body.diets.length, 0);
  const adminDetail = (
    await call("admin", "get", "/admin/users/" + a.member.id)
  ).body;
  assert.equal(adminDetail.diets, undefined);
  await call("owner", "delete", path + "/staff/" + a.trainer.id).expect(200);
  await call("trainer", "get", path + "/assigned").expect(403);
});
test("public signup is member-only and checklist survives plan edits and fresh login", async () => {
  const b = {
    name: "New member",
    email: "signup@test.local",
    password: "test-password-123",
    zone: "Asia/Kolkata",
    city: "Hyderabad",
  };
  await request(app)
    .post("/api/v1/signup")
    .send({ ...b, admin: true })
    .expect(400);
  await request(app).post("/api/v1/signup").send(b).expect(201);
  a.new = await models.User.findOne({ email: b.email });
  const weekday = new Date(day + "T12:00:00Z").getUTCDay();
  await call("new", "put", "/week/" + weekday, {
    items: [{ name: "Squat", sets: 3, reps: 8 }],
  }).expect(200);
  let me = (await call("new", "get", "/me")).body;
  assert.equal(me.session.items[0].name, "Squat");
  await call("new", "put", "/today/" + me.session.items[0].id, {
    done: true,
  }).expect(200);
  await call("new", "put", "/week/" + weekday, { items: [] }).expect(200);
  const login = await request(app)
    .post("/api/v1/login")
    .send({ email: b.email, password: b.password })
    .expect(200);
  me = (
    await request(app)
      .get("/api/v1/me")
      .set("Authorization", "Bearer " + login.body.token)
  ).body;
  assert.equal(me.session.items[0].done, true);
  assert.equal(me.week[0].items.length, 0);
  assert.equal(me.user.password, undefined);
  await call("new", "put", "/today/" + me.session.items[0].id, {
    done: false,
  }).expect(200);
});
test("expired subscription, declined request, manual attendance and audited correction", async () => {
  const path = "/gyms/" + gym,
    user = a.independent;
  await call("owner", "post", path + "/enroll", {
    memberId: user.memberId,
    plan: "Monthly",
    start: offset(day, -4),
    end: offset(day, -1),
  }).expect(200);
  let link = await models.Link.findOne({ gym, user: user.id });
  await call("independent", "post", "/requests/" + link.periods[0].id, {
    state: "accepted",
  }).expect(200);
  const code = (await call("reception", "post", path + "/qr")).body.code;
  await call("independent", "post", "/scan", { code }).expect(403);
  await call("owner", "post", path + "/enroll", {
    memberId: user.memberId,
    plan: "Monthly",
    start: day,
    end: day,
  }).expect(200);
  link = await models.Link.findOne({ gym, user: user.id });
  await call("independent", "post", "/requests/" + link.periods[1].id, {
    state: "declined",
  }).expect(200);
  await call("reception", "post", path + "/manual", {
    memberId: user.memberId,
    reason: "Camera unavailable",
  }).expect(403);
  await call("owner", "post", path + "/enroll", {
    memberId: user.memberId,
    plan: "Monthly",
    start: day,
    end: day,
  }).expect(200);
  link = await models.Link.findOne({ gym, user: user.id });
  await call("independent", "post", "/requests/" + link.periods[2].id, {
    state: "accepted",
  }).expect(200);
  const v = (
    await call("reception", "post", path + "/manual", {
      memberId: user.memberId,
      reason: "Camera unavailable",
    }).expect(200)
  ).body;
  assert.equal(v.actor, a.reception.id);
  assert.equal(v.reason, "Camera unavailable");
  await call("other", "put", "/gyms/" + other + "/attendance/" + v._id, {
    at: v.at,
    reason: "Wrong gym",
  }).expect(404);
  await call("reception", "put", path + "/attendance/" + v._id, {
    at: v.at,
    reason: "Reception confirmed time",
  }).expect(200);
  assert.equal((await models.Visit.findById(v._id)).audit.length, 1);
  await call("owner", "post", path + "/cancel/" + link.periods[2].id).expect(
    200,
  );
  await call("independent", "post", "/scan", { code }).expect(403);
});
test("timezone midnight, inclusive membership and streak across mixed sources", () => {
  const at = new Date("2025-04-01T19:00:00Z");
  assert.equal(localDate(at, "Asia/Kolkata"), "2025-04-02");
  const p = { start: "2025-04-01", end: "2025-04-02", state: "accepted" };
  assert.deepEqual(
    ["2025-03-31", "2025-04-01", "2025-04-02", "2025-04-03"].map((d) =>
      status(p, d),
    ),
    ["upcoming", "active", "active", "expired"],
  );
  const visits = ["2025-03-30", "2025-03-31", "2025-04-01", "2025-04-01"].map(
    (d, i) => ({
      at: new Date(d + "T05:00Z"),
      kind: i % 2 ? "personal" : "gym",
    }),
  );
  assert.deepEqual(streak(visits, "Asia/Kolkata", at), { current: 3, best: 3 });
  assert.deepEqual(
    streak(visits, "Asia/Kolkata", new Date("2025-04-03T12:00Z")),
    { current: 0, best: 3 },
  );
});

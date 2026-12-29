const { test, before, after } = require("node:test");
const assert = require("node:assert/strict"),
  mongoose = require("mongoose"),
  request = require("supertest");
const { randomUUID } = require("node:crypto");
process.env.JWT_SECRET = randomUUID() + randomUUID();
process.env.SMTP_HOST = "";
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
const enrollment = {
  fullName: "Test member",
  address: "12 Hill Road",
  phone: "9876543210",
};
test("rest day reapplication and next-date checklist preserve daily history", async () => {
  const role = "calendarTest";
  a[role] = await require("../services/accounts").create({
    email: "calendar@test.local",
    memberId: "CAL-000001",
    name: "Calendar",
    zone: "Asia/Kolkata",
    city: "Hyderabad",
  });
  const user = a[role].id;
  const { today } = require("../services/workout");
  const tomorrow = offset(day, 1);
  const weekday = new Date(tomorrow + "T12:00Z").getUTCDay();
  const row = { id: randomUUID(), name: "Walk", minutes: 15 };
  await call(role, "put", "/week/" + weekday, { items: [row] }).expect(200);
  const custom = (
    await call(role, "post", "/today", { name: "Stretch", minutes: 5 }).expect(
      200,
    )
  ).body.items[0];
  await call(role, "put", "/today/" + custom.id, { done: true }).expect(200);
  await call(role, "put", "/templates/source", { source: "personal" }).expect(
    200,
  );
  await call(role, "put", "/templates/source", { source: randomUUID() }).expect(
    403,
  );
  const before = await models.Day.findOne({ user, date: day }).lean();
  assert.deepEqual(
    before.items.map((i) => [i.id, i.done]),
    [[custom.id, true]],
  );
  const next = await today(user, tomorrow);
  const legacyDate = offset(tomorrow, 7);
  await models.Day.create({
    user,
    date: legacyDate,
    items: [
      { ...row, id: randomUUID(), done: true },
      { ...row, id: randomUUID(), done: false },
    ],
  });
  const migrated = await today(user, legacyDate);
  assert.deepEqual(
    migrated.items.map((i) => i.origin),
    ["plan", "custom"],
  );
  assert.equal(migrated.items[0].done, true);
  assert.deepEqual(
    next.items.map((i) => [i.name, i.minutes, i.done]),
    [["Walk", 15, false]],
  );
  assert.deepEqual(
    await models.Day.findOne({ user, date: day }).lean(),
    before,
  );
  assert.equal(
    (await models.Workout.findOne({ user, day: weekday })).items[0].id,
    row.id,
  );
});
const fix = () => ({
  latitude: 17,
  longitude: 78,
  accuracy: 10,
  timestamp: Date.now(),
});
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
    a[role] = await require("../services/accounts").create({
      name: role,
      email: role + "@test.local",
      memberId: role.slice(0, 3).toUpperCase() + "-000001",
      zone: "Asia/Kolkata",
      city: "Hyderabad",
    }, role === "admin" ? "admin" : ["owner", "reception", "trainer", "other"].includes(role) ? "gym" : "member");
  const profile = {
    pin: { latitude: 17, longitude: 78 },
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
  enrollment.planId = (
    await call("owner", "post", "/gyms/" + gym + "/plans", {
      name: "Day pass",
      price: 150,
      currency: "INR",
      duration: 1,
      unit: "days",
    }).expect(200)
  ).body.id;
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
test("gym profile loads legacy staff and invitation records without array defaults", async (t) => {
  const user = a.other.id;
  const ids = [randomUUID(), randomUUID()];
  const profiles = models.Gym.collection;
  t.after(() => profiles.deleteMany({ _id: { $in: ids } }));
  await profiles.insertMany([
    { _id: ids[0], name: "Legacy", staff: [{ user, role: "trainer" }] },
    { _id: ids[1], name: "Pending", invites: [{ user, role: "receptionist" }] },
  ]);
  const { body } = await call("other", "get", "/me")
    .set("X-Streakbar-Portal", "gym")
    .expect(200);
  assert.equal(body.gyms.find(g => g.id === other)?.role, "owner");
  assert.equal(body.gyms.find(g => g.id === ids[0])?.role, "trainer");
  assert.ok(!body.gyms.some(g => g.id === ids[1]));
  assert.deepEqual(body.invites, [
    { id: ids[1], name: "Pending", role: "receptionist" },
  ]);
});
test("gym scope, subscription consent, inclusive renewals, concurrent attendance and trainer visibility", async () => {
  const path = "/gyms/" + gym,
    b = { userId: a.member.memberId, ...enrollment, start: day, end: day };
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
  assert.equal(
    await models.Notice.countDocuments({
      recipient: a.member.id,
      type: "enrollment",
    }),
    1,
  );
  const code = (await call("owner", "post", path + "/qr").expect(200)).body
    .code;
  await call("member", "post", "/scan", { code, fix: fix() }).expect(403);
  await call("independent", "post", "/requests/" + link.periods[0].id, {
    state: "accepted",
  }).expect(409);
  for (let i = 0; i < 2; i++)
    await call("member", "post", "/requests/" + link.periods[0].id, {
      state: "accepted",
    }).expect(200);
  await call("reception", "post", path + "/enroll", {
    ...b,
    userId: undefined,
    gymMemberId: link.gymMemberId,
    start: day,
    planId: (
      await call("owner", "post", path + "/plans", {
        name: "Other pass",
        price: 10,
        currency: "INR",
        duration: 2,
        unit: "days",
      })
    ).body.id,
  }).expect(409);
  await call("reception", "post", path + "/enroll", {
    ...b,
    userId: undefined,
    gymMemberId: link.gymMemberId,
    start: offset(day, 1),
    end: offset(day, 30),
  }).expect(200);
  const scans = await Promise.all(
    Array.from({ length: 8 }, () =>
      call("member", "post", "/scan", { code, fix: fix() }).expect(200),
    ),
  );
  assert.equal(scans[0].body.membership, link.id);
  assert.equal(new Set(scans.map((s) => s.body._id)).size, 1);
  await call("member", "post", "/scan", { code: "invalid" }).expect(410);
  await cache.set("streakbar:scan:" + code, gym, 1);
  await new Promise((r) => setTimeout(r, 1050));
  await call("member", "post", "/scan", { code, fix: fix() }).expect(410);
  const location = (
    await call("member", "post", "/locations", {
      name: "Home",
      pin: { latitude: 17, longitude: 78 },
      zone: "Asia/Kolkata",
    })
  ).body;
  await call("independent", "post", "/scan", { code: location.token }).expect(
    410,
  );
  const personal = await call("member", "post", "/scan", {
    code: location.token,
    fix: fix(),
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
  a.new = await models.MemberAccount.findOne({ email: b.email });
  const weekday = new Date(day + "T12:00:00Z").getUTCDay();
  await call("new", "put", "/workouts/" + weekday, {
    items: [{ name: "Squat", sets: 3, reps: 8 }],
  }).expect(200);
  let me = (await call("new", "get", "/me")).body;
  assert.equal(me.session.items[0].name, "Squat");
  await call("new", "put", "/today/" + me.session.items[0].id, {
    done: true,
  }).expect(200);
  await call("new", "put", "/workouts/" + weekday, { items: [] }).expect(200);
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
    userId: user.memberId,
    ...enrollment,
    start: offset(day, -4),
    end: offset(day, -1),
  }).expect(200);
  let link = await models.Link.findOne({ gym, user: user.id });
  await call("independent", "post", "/requests/" + link.periods[0].id, {
    state: "accepted",
  }).expect(200);
  const code = (await call("reception", "post", path + "/qr")).body.code;
  await call("independent", "post", "/scan", { code, fix: fix() }).expect(403);
  await call("owner", "post", path + "/enroll", {
    gymMemberId: link.gymMemberId,
    ...enrollment,
    start: day,
    end: day,
  }).expect(200);
  link = await models.Link.findOne({ gym, user: user.id });
  await call("independent", "post", "/requests/" + link.periods[1].id, {
    state: "declined",
  }).expect(200);
  await call("reception", "post", path + "/manual", {
    gymMemberId: link.gymMemberId,
    reason: "Camera unavailable",
  }).expect(403);
  await call("owner", "post", path + "/enroll", {
    gymMemberId: link.gymMemberId,
    ...enrollment,
    start: day,
    end: day,
  }).expect(200);
  link = await models.Link.findOne({ gym, user: user.id });
  await call("independent", "post", "/requests/" + link.periods[2].id, {
    state: "accepted",
  }).expect(200);
  const v = (
    await call("reception", "post", path + "/manual", {
      gymMemberId: link.gymMemberId,
      reason: "Camera unavailable",
    }).expect(200)
  ).body;
  assert.equal(v.membership, link.id);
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
  await call("independent", "post", "/scan", { code, fix: fix() }).expect(403);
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
test("distance boundaries, location freshness, accuracy, month ends and UTC expiry", () => {
  const { verifyPosition } = require("../services/geofence"),
    { expiry } = require("../services/plans"),
    notices = require("../services/notices");
  const now = Date.now(),
    pin = { latitude: 0, longitude: 0 },
    point = (m) => ({
      latitude: 0,
      longitude: ((m / 6371008.8) * 180) / Math.PI,
      accuracy: 5,
      timestamp: now,
    });
  for (const m of [999, 1000])
    assert.doesNotThrow(() => verifyPosition(pin, point(m), now));
  for (const fix of [
    point(1001),
    { ...point(0), timestamp: now - 60001 },
    { ...point(0), accuracy: 101 },
  ])
    assert.throws(() => verifyPosition(pin, fix, now));
  assert.throws(() => verifyPosition({}, point(0), now));
  assert.equal(expiry("2024-01-31", 1, "months"), "2024-02-29");
  assert.equal(expiry("2025-01-31", 1, "months"), "2025-02-28");
  assert.equal(expiry("2024-02-01", 1, "months"), "2024-02-29");
  assert.equal(
    notices.expiry(new Date("2024-01-31T15:45:00Z")).toISOString(),
    "2024-02-29T15:45:00.000Z",
  );
});
test("custom grants, XLSX sheet scope, templates and notification isolation", async () => {
  const path = "/gyms/" + gym,
    id = randomUUID();
  await call("admin", "put", "/admin" + path + "/roles/" + id, {
    name: "Limited",
    permissions: ["roster", "export"],
  }).expect(200);
  await call("owner", "put", path + "/staff-role", {
    user: a.reception.id,
    role: id,
  }).expect(200);
  await call("reception", "get", path + "/dashboard").expect(403);
  await call("reception", "get", "/gyms/" + other + "/report").expect(403);
  async function readBook() {
    const response = await call("reception", "get", path + "/export")
      .buffer(true)
      .parse((response, cb) => {
        const parts = [];
        response.on("data", (b) => parts.push(b));
        response.on("end", () => cb(null, Buffer.concat(parts)));
      })
      .expect(200);
    const book = new (require("exceljs").Workbook)();
    await book.xlsx.load(response.body);
    return book;
  }
  const limited = await readBook();
  assert.ok(limited.getWorksheet("memberships"));
  assert.equal(limited.getWorksheet("analytics"), undefined);
  await call("owner", "put", path + "/roles/" + id, {
    name: "Analytics",
    permissions: ["roster", "analytics", "export"],
  }).expect(200);
  const full = await readBook();
  const report = (await call("reception", "get", path + "/report")).body;
  assert.equal(
    full.getWorksheet("attendance").rowCount,
    report.attendance.length + 1,
  );
  const link = await models.Link.findOne({ gym, user: a.member.id });
  assert.match(link.gymMemberId, /^TEST-CLUB-\d{6}$/);
  const snapshot = link.periods[0];
  assert.equal(snapshot.price, 150);
  await call("owner", "put", path + "/plans/" + enrollment.planId, {
    name: "Updated",
    price: 500,
    currency: "INR",
    duration: 1,
    unit: "days",
  }).expect(200);
  assert.equal((await models.Link.findById(link.id)).periods[0].price, 150);
  const content = {
    name: "Strength day",
    kind: "workout",
    description: "Weekly",
    goals: ["bulk"],
    weight: "All",
    difficulty: "beginner",
    focus: "strength",
    meals: [],
    notes: "",
    schedule: [
      {
        day: new Date(day + "T12:00Z").getUTCDay(),
        items: [{ name: "Squat", sets: 2, reps: 8 }],
      },
    ],
    status: "published",
  };
  const t = (
    await call("owner", "post", "/templates/" + gym, content).expect(200)
  ).body;
  const assignment = (
    await call("owner", "post", "/templates/" + gym + "/" + t._id + "/assign", {
      user: a.member.id,
      effective: day,
    }).expect(200)
  ).body;
  const repeated = await call(
    "owner",
    "post",
    "/templates/" + gym + "/" + t._id + "/assign",
    { user: a.member.id, effective: day },
  ).expect(200);
  assert.equal(repeated.body._id, assignment._id);
  const assignedRow = {
    assignment: assignment._id,
    plannerDay: content.schedule[0].day,
    index: 0,
    name: "Squat",
    reps: 99,
  };
  await Promise.all(
    [1, 2].map(() => call("member", "post", "/today", assignedRow).expect(200)),
  );
  const rows = (await call("member", "get", "/me")).body.session.items.filter(
    (i) => i.entryKey?.startsWith(assignment._id + ":"),
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].reps, 8);
  await require("../services/notices").scheduleExpiries();
  await require("../services/notices").scheduleExpiries();
  assert.equal(
    await models.Notice.countDocuments({
      recipient: a.member.id,
      type: "expiry",
    }),
    1,
  );
  await call("member", "put", "/templates/source", {
    source: assignment._id,
  }).expect(200);
  let me = (await call("member", "get", "/me")).body;
  await call("member", "put", "/today/" + me.session.items[0].id, {
    done: true,
  }).expect(200);
  await call("member", "put", "/templates/source", {
    source: "personal",
  }).expect(200);
  await call("member", "put", "/templates/source", {
    source: assignment._id,
  }).expect(200);
  assert.equal(
    (await call("member", "get", "/me")).body.session.items[0].done,
    true,
  );
  await call("owner", "put", "/templates/" + gym + "/" + t._id, {
    ...content,
    status: "archived",
    name: "Archived",
  }).expect(200);
  assert.equal(
    (await call("member", "get", "/templates/mine")).body[0].content.name,
    "Strength day",
  );
  const n = (await call("member", "get", "/notifications")).body.find(
    (n) => n.type === "assignment",
  );
  assert.ok(n);
  await call("independent", "put", "/notifications/" + n._id).expect(404);
  await call("member", "put", "/notifications/all").expect(200);
  assert.ok(
    (await call("member", "get", "/notifications")).body.every((n) => n.read),
  );
  await models.Notice.updateOne(
    { _id: n._id },
    { $set: { expires: new Date(0) } },
  );
  assert.ok(
    !(await call("member", "get", "/notifications")).body.some(
      (r) => r._id === n._id,
    ),
  );
  await call("owner", "post", path + "/cancel/" + snapshot.id).expect(200);
  await call("member", "post", "/today", assignedRow).expect(403);
  assert.equal(
    (await call("member", "get", "/me")).body.session.source,
    "personal",
  );
  assert.ok(
    (await models.Day.findOne({ user: a.member.id, date: day })).banks[
      assignment._id
    ].some((i) => i.done),
  );
  assert.equal((await call("member", "get", "/templates/mine")).body.length, 0);
});
test("admin gym creation is retry-safe and gym access is scoped", async () => {
  const body = {
    requestId: randomUUID(),
    ownerEmail: a.owner.email,
    name: "Admin-created club",
    city: "Hyderabad",
    locality: "Hills",
    address: "Test address",
    hours: "7 am to 9 pm",
    contact: "Desk",
    amenities: [],
    plans: ["Legacy"],
    zone: "Asia/Kolkata",
  };
  const endpoint = "/admin/gyms";
  await call("owner", "post", endpoint, body).expect(403);
  const first = (await call("admin", "post", endpoint, body).expect(200)).body;
  const second = (await call("admin", "post", endpoint, body).expect(200)).body;
  assert.equal(first._id, second._id);
  assert.equal(await models.Gym.countDocuments({ name: body.name }), 1);
  await call("owner", "get", "/gyms/" + first._id + "/onboard").expect(404);
  await call("owner", "get", "/gyms/" + first._id + "/access").expect(200);
  await call("other", "get", "/gyms/" + first._id + "/access").expect(403);
  await call("admin", "get", endpoint + "/" + first._id).expect(200);
  assert.ok(
    (await models.Notice.collection.indexes()).some(
      (index) => index.key.expires === 1 && index.expireAfterSeconds === 0,
    ),
  );
});
test("personal diet and profile ownership, workout location validation", async () => {
  const diet = {
    name: "Training meals",
    goal: "Maintenance",
    notes: "",
    meals: [
      {
        name: "Breakfast",
        food: "Oats",
        portion: "50 g",
        day: "Monday",
        kcal: 190,
        protein: 6,
        estimated: false,
      },
    ],
  };
  const saved = (
    await call("member", "post", "/templates/personal", diet).expect(200)
  ).body;
  assert.deepEqual(saved.content.meals, diet.meals);
  await call("independent", "put", "/templates/personal/" + saved._id, diet).expect(
    404,
  );
  await call("member", "put", "/templates/personal/" + saved._id, {
    ...diet,
    goal: "Custom",
  }).expect(200);
  assert.equal(
    (await call("member", "get", "/templates/personal")).body[0].content.goal,
    "Custom",
  );
  await call("member", "delete", "/templates/personal/" + saved._id).expect(
    200,
  );
  await call("member", "put", "/account", {
    name: "Updated member",
    city: "Hyderabad",
    zone: "Asia/Kolkata",
    phone: "9876543210",
  }).expect(200);
  assert.equal(
    (await call("member", "get", "/me")).body.user.phone,
    "9876543210",
  );
  const point = { latitude: 17, longitude: 78 };
  const loc = (
    await call("member", "post", "/locations", {
      name: "Park",
      zone: "Asia/Kolkata",
      pin: point,
    }).expect(200)
  ).body;
  await call("member", "post", "/scan", {
    code: loc.token,
    fix: { ...fix(), latitude: 16 },
  }).expect(403);
  await call("member", "post", "/scan", { code: loc.token }).expect(400);
  const first = (
    await call("member", "post", "/scan", {
      code: loc.token,
      fix: fix(),
    }).expect(200)
  ).body;
  assert.equal(
    (
      await call("member", "post", "/scan", {
        code: loc.token,
        fix: fix(),
      }).expect(200)
    ).body._id,
    first._id,
  );
});

test("gym profile images use gym-owned S3 tickets and publish verified images", async (t) => {
  const { S3Client, HeadObjectCommand } = require("@aws-sdk/client-s3");
  const overrides = {
    S3_BUCKET: "streakbar-test-media",
    CLOUDFRONT_URL: "https://media.streakbar.test",
    AWS_REGION: "ap-south-1",
    AWS_ACCESS_KEY_ID: "test-access-key",
    AWS_SECRET_ACCESS_KEY: "test-secret-key",
  };
  const original = Object.fromEntries(
    Object.keys(overrides).map((key) => [key, process.env[key]]),
  );
  Object.assign(process.env, overrides);
  t.after(() => {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const objects = new Map();
  t.mock.method(S3Client.prototype, "send", async (command) => {
    assert.ok(command instanceof HeadObjectCommand);
    assert.equal(command.input.Bucket, overrides.S3_BUCKET);
    const object = objects.get(command.input.Key);
    if (!object)
      throw Object.assign(Error("Missing test object"), {
        $metadata: { httpStatusCode: 404 },
      });
    return object;
  });
  const path = "/gyms/" + gym + "/photo";
  const image = { slot: "logo", mimeType: "image/png", sizeBytes: 42 };
  await call("reception", "post", path, image).expect(403);
  await call("owner", "post", path, {
    ...image,
    sizeBytes: 11 * 1024 * 1024,
  }).expect(400);
  const legacy = "/photos/club.jpg";
  await models.Gym.updateOne({ _id: gym }, { $set: { photos: [legacy] } });
  async function presign(slot) {
    const ticket = (
      await call("owner", "post", path, { ...image, slot }).expect(200)
    ).body;
    const url = new URL(ticket.url);
    assert.ok(
      url.searchParams.get("X-Amz-SignedHeaders").includes("content-length"),
    );
    assert.ok(
      url.searchParams.get("X-Amz-SignedHeaders").includes("content-type"),
    );
    assert.equal(ticket.headers["If-None-Match"], "*");
    const key = url.pathname.slice(1);
    assert.ok(key.startsWith("gyms/" + gym + "/" + slot + "/"));
    return {
      uploadId: ticket.uploadId,
      key,
      url: overrides.CLOUDFRONT_URL + "/" + key,
    };
  }
  const logo = await presign("logo");
  await call("owner", "post", path + "/confirm", { url: logo.url }).expect(400);
  await call("owner", "post", path + "/confirm", logo).expect(409);
  objects.set(logo.key, { ContentType: "image/webp", ContentLength: 42 });
  await call("owner", "post", path + "/confirm", logo).expect(400);
  assert.equal((await models.Gym.findById(gym)).logoUrl, undefined);
  objects.set(logo.key, { ContentType: "image/png", ContentLength: 42 });
  await call("owner", "post", path + "/confirm", logo).expect(200);
  const banner = await presign("banner");
  const photos = [await presign("ambience"), await presign("ambience")];
  for (const ticket of [banner, ...photos]) {
    objects.set(ticket.key, { ContentType: "image/png", ContentLength: 42 });
    await call("owner", "post", path + "/confirm", ticket).expect(200);
  }
  await call("owner", "post", path + "/confirm", photos[0]).expect(200);
  await models.Gym.updateOne({ _id: gym }, { $set: { status: "approved" } });
  const profile = (
    await call("member", "get", "/gym-profile/" + gym).expect(200)
  ).body;
  assert.equal(profile.logoUrl, logo.url);
  assert.equal(profile.bannerUrl, banner.url);
  assert.deepEqual(profile.photos, [legacy]);
  assert.deepEqual(
    profile.ambiencePhotos,
    photos.map((p) => p.url),
  );
  const discovery = (
    await request(app).get("/api/v1/discovery").expect(200)
  ).body.find((g) => g._id === gym);
  assert.equal(discovery.bannerUrl, banner.url);
  await call("reception", "delete", path + "/logo", { url: logo.url }).expect(403);
  await call("owner", "delete", path + "/logo", { url: banner.url }).expect(409);
  await call("owner", "delete", path + "/logo", { url: logo.url }).expect(200);
  const withoutLogo = await models.Gym.findById(gym);
  assert.equal(withoutLogo.logoUrl, undefined);
  assert.equal(withoutLogo.bannerUrl, banner.url);
  await call("owner", "delete", path + "/banner", { url: banner.url }).expect(200);
  const withoutBanner = await models.Gym.findById(gym);
  assert.equal(withoutBanner.bannerUrl, undefined);
  assert.equal(withoutBanner.status, "approved");
  assert.deepEqual([...withoutBanner.ambiencePhotos], photos.map((p) => p.url));
  await call("owner", "delete", path + "/ambience", {
    url: photos[0].url,
  }).expect(200);
  assert.deepEqual((await models.Gym.findById(gym)).ambiencePhotos, [
    photos[1].url,
  ]);
});

test("map permission choices are persisted per account and browser", async () => {
  const path = "/account/location-permission";
  const browserId = randomUUID();
  const otherBrowser = randomUUID();
  await request(app)
    .put("/api/v1" + path)
    .send({ browserId, choice: "granted" })
    .expect(401);
  await call("member", "put", path, { browserId, choice: "granted" }).expect(
    200,
  );
  await call("member", "put", path, { browserId, choice: "denied" }).expect(
    200,
  );
  await call("member", "put", path, {
    browserId: otherBrowser,
    choice: "granted",
  }).expect(200);
  await call("independent", "put", path, {
    browserId,
    choice: "granted",
  }).expect(200);
  await call("member", "put", path, { browserId, choice: "prompt" }).expect(
    400,
  );
  const choices = await models.LocationPermission.find({ user: a.member.id });
  assert.equal(choices.length, 2);
  assert.equal(
    choices.find((row) => row.browserId === browserId).choice,
    "denied",
  );
  assert.equal(
    choices.find((row) => row.browserId === otherBrowser).choice,
    "granted",
  );
  assert.equal(
    (
      await models.LocationPermission.findOne({
        user: a.independent.id,
        browserId,
      })
    ).choice,
    "granted",
  );
});

test("switch gyms and renew using only the local membership history", async () => {
  const member = a.new;
  assert.match(member.memberId, /^NEW-\d{6}$/);
  const first = "/gyms/" + gym,
    second = "/gyms/" + other;
  const details = { ...enrollment, userId: member.memberId, start: day };
  const lookup = await call(
    "owner",
    "get",
    first + "/lookup?userId=" + member.memberId,
  ).expect(200);
  assert.equal(lookup.body.name, member.name);
  const initial = await Promise.all(
    [1, 2].map(() =>
      call("owner", "post", first + "/enroll", details).expect(200),
    ),
  );
  const membership = initial[0].body;
  assert.equal(initial[1].body.id, membership.id);
  assert.equal(initial[1].body.gymMemberId, membership.gymMemberId);
  await call("new", "post", "/requests/" + membership.id, {
    state: "accepted",
  }).expect(200);
  const plan = (
    await call("other", "post", second + "/plans", {
      name: "Week pass",
      duration: 1,
      unit: "weeks",
      currency: "INR",
      price: 100,
    }).expect(200)
  ).body;
  const switched = (
    await call("other", "post", second + "/enroll", {
      ...details,
      planId: plan.id,
      fullName: "Other enrollment",
    }).expect(200)
  ).body;
  assert.notEqual(switched.gymMemberId, membership.gymMemberId);
  await call("new", "post", "/requests/" + switched.id, {
    state: "accepted",
  }).expect(200);
  const renew = {
    ...enrollment,
    gymMemberId: membership.gymMemberId,
    start: offset(day, 1),
  };
  await call(
    "other",
    "get",
    second + "/lookup?gymMemberId=" + membership.gymMemberId,
  ).expect(404);
  await call("other", "post", second + "/enroll", {
    ...renew,
    planId: plan.id,
  }).expect(404);
  await call("other", "post", second + "/manual", {
    gymMemberId: membership.gymMemberId,
    reason: "Desk",
  }).expect(404);
  const history = (
    await call(
      "owner",
      "get",
      first + "/lookup?gymMemberId=" + membership.gymMemberId,
    ).expect(200)
  ).body;
  assert.equal(history.totalDays, 1);
  assert.equal(history.periods.length, 1);
  assert.equal(history.name, enrollment.fullName);
  assert.equal(history.phone, enrollment.phone);
  const renewed = (
    await call("owner", "post", first + "/enroll", renew).expect(200)
  ).body;
  assert.equal(renewed.gymMemberId, membership.gymMemberId);
  assert.notEqual(renewed.id, membership.id);
  await call("new", "post", "/requests/" + renewed.id, {
    state: "accepted",
  }).expect(200);
  const me = (await call("new", "get", "/me").expect(200)).body;
  assert.equal(me.user.userId, member.memberId);
  assert.equal(me.links.length, 2);
  assert.equal(me.links.find((l) => l.gym === gym).periods.length, 2);
  assert.equal(me.links.find((l) => l.gym === other).periods.length, 1);
});

test("walk-in enrollment records an address, supports check-in and renews locally", async () => {
  const path = "/gyms/" + gym;
  const body = {
    ...enrollment,
    fullName: "Walk-in Member",
    manual: true,
    start: day,
  };
  await call("owner", "post", path + "/enroll", {
    ...body,
    address: " ",
  }).expect(400);
  const created = (
    await call("owner", "post", path + "/enroll", body).expect(200)
  ).body;
  const retry = (
    await call("owner", "post", path + "/enroll", body).expect(200)
  ).body;
  assert.equal(retry.id, created.id);
  const id = created.gymMemberId;
  const details = (
    await call("owner", "get", path + "/lookup?gymMemberId=" + id).expect(200)
  ).body;
  assert.equal(details.address, body.address);
  assert.equal(details.manual, true);
  assert.equal(details.periods[0].status, "active");
  await call("owner", "post", path + "/manual", {
    gymMemberId: id,
    reason: "Walk-in visit",
  }).expect(200);
  await call("owner", "post", path + "/enroll", {
    ...enrollment,
    gymMemberId: id,
    start: offset(day, 1),
  }).expect(200);
  const row = (
    await call("owner", "get", path + "/dashboard").expect(200)
  ).body.rows.find((r) => r.gymMemberId === id);
  assert.equal(row.periods.length, 2);
  assert.equal(row.periods[1].state, "accepted");
  assert.equal(row.periods[0].address, body.address);
  await call(
    "other",
    "get",
    "/gyms/" + other + "/lookup?gymMemberId=" + id,
  ).expect(404);
});

test("Google member login creates once, links existing accounts, and issues member-only sessions", async (t) => {
  const google = require("../services/googleLogin");
  const claims = {
    uid: "google-user",
    email: "google@test.local",
    email_verified: true,
    name: "Google Member",
    firebase: { sign_in_provider: "google.com" },
  };
  t.mock.method(google, "verify", async () => claims);
  const login = () =>
    request(app)
      .post("/api/v1/login/google")
      .set("X-Streakbar-Portal", "users")
      .send({ idToken: "fixture", zone: "UTC" });
  const [first, second] = await Promise.all([
    login().expect(200),
    login().expect(200),
  ]);
  const me = async (r) =>
    (
      await request(app)
        .get("/api/v1/me")
        .set("Authorization", "Bearer " + r.body.token)
        .expect(200)
    ).body.user;
  assert.equal((await me(first))._id, (await me(second))._id);
  assert.deepEqual(
    [first, second].map(r => r.body.newMemberId).filter(Boolean),
    [(await me(first))._id],
  );
  assert.equal((await login().expect(200)).body.newMemberId, undefined);
  assert.match((await me(first)).userId, /^GOO-\d{6}$/);
  await request(app)
    .post("/api/v1/login")
    .send({ email: claims.email, password: "any-password" })
    .expect(401);
  claims.uid = "existing-admin";
  claims.email = a.admin.email;
  const linked = await login().expect(200);
  assert.notEqual((await me(linked))._id, a.admin.id);
  await request(app)
    .get("/api/v1/admin")
    .set("Authorization", "Bearer " + linked.body.token)
    .expect(403);
  await request(app)
    .get("/api/v1/gyms/" + gym + "/dashboard")
    .set("Authorization", "Bearer " + linked.body.token)
    .expect(403);
  claims.email_verified = false;
  await login().expect(401);
});

test("member and gym sessions restore independently, expire after three months, and revoke on logout", async () => {
  const jwt = require("jsonwebtoken");
  const { monthsFrom } = require("../services/sessions");
  assert.equal(
    monthsFrom(new Date("2027-01-31T12:00:00Z"), 3).toISOString(),
    "2027-04-30T12:00:00.000Z",
  );
  const credentials = {
    email: "session@test.local",
    password: "password-session-123",
  };
  const browser = request.agent(app);
  const issue = await browser
    .post("/api/v1/signup")
    .set("X-Streakbar-Portal", "users")
    .send({ ...credentials, name: "Session Member", city: "City", zone: "UTC" })
    .expect(201);
  assert.match(issue.headers["set-cookie"][0], /sb_refresh_users=.*HttpOnly/);
  const claims = jwt.decode(issue.body.token);
  assert.equal(claims.exp - claims.iat, 3600);
  const row = await models.RefreshSession.findById(claims.sid);
  assert.ok(Math.abs(row.expires - monthsFrom(new Date(), 3)) < 60000);
  await browser.post("/api/v1/login").set("X-Streakbar-Portal", "gym").send(credentials).expect(401);
  const gymLogin = await browser
    .post("/api/v1/signup")
    .set("X-Streakbar-Portal", "gym")
    .send({ ...credentials, password: "gym password 123", name: "Gym", city: "City", zone: "UTC" })
    .expect(201);
  assert.match(gymLogin.headers["set-cookie"][0], /sb_refresh_gym=/);
  const refresh = (portal) =>
    browser.post("/api/v1/session/refresh").set("X-Streakbar-Portal", portal);
  const renewed = (await refresh("users").expect(200)).body.token;
  assert.equal(jwt.decode(renewed).sid, claims.sid);
  await browser
    .post("/api/v1/session/logout")
    .set("X-Streakbar-Portal", "users")
    .expect(204);
  await refresh("users").expect(401);
  await request(app)
    .get("/api/v1/me")
    .set("Authorization", "Bearer " + renewed)
    .expect(401);
  await refresh("gym").expect(200);
  await models.RefreshSession.updateOne(
    { _id: jwt.decode(gymLogin.body.token).sid },
    { $set: { expires: new Date(Date.now() - 1000) } },
  );
  await refresh("gym").expect(401);
  await request(app)
    .get("/api/v1/me")
    .set("Authorization", "Bearer " + gymLogin.body.token)
    .expect(401);
});

test("admin sessions have a fixed one-month lifetime and independent logout", async () => {
  const { monthsFrom } = require("../services/sessions");
  const jwt = require("jsonwebtoken");
  assert.equal(
    monthsFrom(new Date("2028-01-31T12:00:00Z"), 1).toISOString(),
    "2028-02-29T12:00:00.000Z",
  );
  const password = "admin-session-fixture";
  await a.admin.updateOne({
    password: await require("bcryptjs").hash(password, 4),
  });
  const browser = request.agent(app);
  const login = (portal) =>
    browser
      .post("/api/v1/login")
      .set("X-Streakbar-Portal", portal)
      .send({ email: a.admin.email, password });
  const refresh = (portal) =>
    browser.post("/api/v1/session/refresh").set("X-Streakbar-Portal", portal);
  const dashboard = (access) =>
    request(app)
      .get("/api/v1/admin")
      .set("Authorization", "Bearer " + access);
  for (const portal of ["users", "gym"]) {
    await login(portal).expect(401);
  }
  const first = await login("admin").expect(200);
  assert.match(first.headers["set-cookie"][0], /sb_refresh_admin=.*HttpOnly/);
  const claims = jwt.decode(first.body.token);
  assert.equal(claims.exp - claims.iat, 3600);
  const session = await models.RefreshSession.findById(claims.sid);
  assert.ok(Math.abs(session.expires - monthsFrom(new Date(), 1)) < 60000);
  const renewed = await refresh("admin").expect(200);
  await dashboard(renewed.body.token).expect(200);
  assert.equal(
    +(await models.RefreshSession.findById(claims.sid)).expires,
    +session.expires,
  );
  await browser
    .post("/api/v1/session/logout")
    .set("X-Streakbar-Portal", "admin")
    .expect(204);
  await refresh("admin").expect(401);
  await dashboard(renewed.body.token).expect(401);
  await refresh("users").expect(401);
  await refresh("gym").expect(401);
  const next = await login("admin").expect(200);
  await models.RefreshSession.updateOne(
    { _id: jwt.decode(next.body.token).sid },
    { $set: { expires: new Date(Date.now() - 1000) } },
  );
  await refresh("admin").expect(401);
  await dashboard(next.body.token).expect(401);
});
test("owner edits preserve initial review, approval and admin suspension", async () => {
  const profile = {
    name: "Profile test", city: "Hyderabad", locality: "Central",
    address: "Club road", contact: "Desk", hours: "Daily",
    amenities: ["Cardio"], plans: ["Monthly"], zone: "Asia/Kolkata",
  };
  const club = (await call("owner", "post", "/gyms", profile).expect(200)).body;
  assert.equal(club.status, "pending");
  const edit = async (bio, expected) => {
    await call("owner", "put", "/gyms/" + club._id + "/profile", {
      ...profile, bio, status: expected === "approved" ? "pending" : "approved",
    }).expect(200);
    const saved = await models.Gym.findById(club._id);
    assert.equal(saved.status, expected);
    assert.equal(saved.bio, bio);
  };
  await edit("Awaiting review", "pending");
  const queue = "/admin/pending-gyms";
  await call("owner", "get", queue).expect(403);
  const pending = async () =>
    (await call("admin", "get", queue).expect(200)).body.find(g => g._id === club._id);
  assert.equal((await pending()).name, profile.name);
  const adminPath = "/admin/gyms/" + club._id;
  await call("admin", "put", adminPath, { status: "approved" }).expect(200);
  assert.equal(await pending(), undefined);
  await edit("First edit", "approved");
  await edit("Second edit", "approved");
  await call("member", "get", "/gym-profile/" + club._id).expect(200);
  await call("admin", "put", adminPath, { status: "suspended" }).expect(200);
  await edit("Still suspended", "suspended");
});
test("plan deletion is scoped and preserves membership history", async () => {
  const path = "/gyms/" + gym + "/plans/" + enrollment.planId;
  const history = () => models.Link.findOne({ gym, user: a.member.id }).lean();
  const before = await history();
  assert.ok(before.periods.length);
  await call("owner", "delete", "/gyms/" + other + "/plans/" + enrollment.planId).expect(403);
  await call("owner", "delete", path).expect(200);
  await call("owner", "delete", path).expect(404);
  assert.deepEqual(await history(), before);
  assert.ok(!(await models.Gym.findById(gym)).offers.some(p => p.id === enrollment.planId));
});

test("weekly workouts are gym scoped and published edits follow assignments without resetting tracking", async () => {
  const club = await models.Gym.create({
    name: "Training club", zone: "Asia/Kolkata", status: "approved",
    staff: [{user:a.owner.id,role:"owner"},{user:a.trainer.id,role:"trainer"}],
  });
  const path = "/templates/" + club.id;
  const weekday = new Date(day + "T12:00Z").getUTCDay();
  const plan = {
    name:"Weekly strength",kind:"workout",goals:[],weight:"All",focus:"strength",
    description:"",notes:"",difficulty:"beginner",status:"published",meals:[],
    schedule:[
      {day:weekday,items:[{name:"Row",sets:3,reps:8}]},
      {day:(weekday+1)%7,items:[{name:"Walk",minutes:30}]},
    ],
  };
  for (const role of ["client","peer","expired"]) {
    a[role] = await require("../services/accounts").create({
      name:role,email:role+"@test.local",memberId:role.slice(0,3).toUpperCase()+"-004820",zone:club.zone,
    });
    await models.Link.create({
      gym:club.id,user:a[role].id,gymMemberId:randomUUID(),
      trainer:role==="peer"?undefined:a.trainer.id,
      periods:[{id:randomUUID(),state:"accepted",start:offset(day,-5),end:role==="expired"?offset(day,-1):day}],
    });
  }
  const members = (await call("trainer","get",path+"?kind=workout").expect(200)).body.members;
  assert.deepEqual(members.map(m=>m._id),[a.client.id]);
  await call("client","post",path,plan).expect(403);
  const t=(await call("trainer","post",path,plan).expect(200)).body;
  const url=path+"/"+t._id;
  await call("other","put","/templates/"+other+"/"+t._id,plan).expect(404);
  const assign=(role,member)=>call(role,"post",url+"/assign",{user:a[member].id,effective:day});
  await assign("trainer","peer").expect(403);
  await assign("owner","expired").expect(403);
  await assign("owner","independent").expect(403);
  await assign("owner","peer").expect(200);
  const source=(await assign("trainer","client").expect(200)).body._id;
  await call("peer","put","/templates/source",{source}).expect(403);
  await call("client","put","/templates/source",{source}).expect(200);
  const session=async()=> (await call("client","get","/me").expect(200)).body.session;
  const [row]=(await session()).items;
  assert.equal(row.name,"Row");
  await call("client","put","/today/"+row.id,{done:true}).expect(200);
  t.content.schedule[0].items[0].reps=12;
  await call("owner","put",url,t.content).expect(200);
  for(const role of ["peer","client"]){
    const mine=(await call(role,"get","/templates/mine").expect(200)).body;
    assert.equal(mine.length,1);
    assert.deepEqual(mine[0].content.schedule,t.content.schedule);
  }
  await call("client","put","/templates/source",{source}).expect(200);
  const [updated]=(await session()).items;
  assert.equal(updated.done,true);
  assert.equal(updated.reps,12);
  assert.equal(updated.id,row.id);

  const remove = (role, member) =>
    call(role, "delete", url + "/assign/" + a[member].id);
  await remove("trainer", "peer").expect(403);
  await remove("other", "client").expect(403);
  await remove("client", "client").expect(403);
  await models.Assignment.create({
    gym: club.id, user: a.client.id, template: randomUUID(),
    effective: offset(day, -1), content: plan,
  });
  await remove("trainer", "client").expect(200);
  await remove("trainer", "client").expect(409);
  assert.deepEqual((await call("client","get","/templates/mine")).body, []);
  assert.equal((await session()).source,"personal");
  const stored = await models.Day.findOne({user:a.client.id,date:day});
  assert.equal(stored.banks[source][0].done,true);
  assert.equal((await call("peer","get","/templates/mine")).body.length,1);
  await call("client","put","/templates/source",{source}).expect(403);
  await remove("owner","peer").expect(200);
  await assign("owner","peer").expect(200);
  await remove("owner","peer").expect(200);
  await assign("owner","peer").expect(200);
  assert.equal((await call("peer","get","/templates/mine")).body.length,1);

});

test("personal attendance codes are unique, stable and preserve printed passes", async () => {
  a.passOwner = await require("../services/accounts").create({
    name: "Naveed", email: "passes@test.local", memberId: "NAV-122034",
    zone: "Asia/Kolkata", city: "Hyderabad",
  });
  const location = (await call("passOwner", "post", "/locations", {
    name: "Home", pin: { latitude: 17, longitude: 78 }, zone: "Asia/Kolkata",
  }).expect(200)).body;
  assert.match(location.token, /^NAV-\d{6}$/);
  assert.notEqual(location.token, a.passOwner.memberId);
  const old = await models.Location.create({
    name: "Old pass", zone: "Asia/Kolkata", user: a.passOwner.id,
    token: randomUUID().replaceAll("-", ""), revoked: false, pin: location.pin,
  });
  const getPass = async () => (await call("passOwner", "get", "/me").expect(200))
    .body.locations.find(l => l._id === old.id);
  const [first, second] = await Promise.all([getPass(), getPass()]);
  assert.match(first.token, /^NAV-\d{6}$/);
  assert.equal(first.token, second.token);
  assert.notEqual(first.token, location.token);
  assert.equal(first.legacyToken, undefined);
  await call("passOwner", "post", "/scan", { code: old.token, fix: fix() }).expect(200);
  await call("passOwner", "post", "/scan", { code: first.token.toLowerCase(), fix: fix() }).expect(200);
  await call("passOwner", "delete", "/locations/" + old.id).expect(200);
  for (const code of [old.token, first.token])
    await call("passOwner", "post", "/scan", { code }).expect(410);
});

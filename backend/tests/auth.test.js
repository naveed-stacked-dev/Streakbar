const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const bcrypt = require("bcryptjs");
const { setTimeout: delay } = require("node:timers/promises");
const { authFixture } = require("./authFixture");
let f;
before(async () => {
  f = await authFixture();
});
after(async () => {
  await f?.close();
});

for (const portal of ["users", "gym"]) {
  test(portal + " account recovery, revocation and SMTP failures", async () => {
    const browser = request.agent(f.app);
    const post = (path, body, scope = portal) =>
      browser
        .post("/api/v1/" + path)
        .set("X-Streakbar-Portal", scope)
        .send(body);
    const Account = portal === "gym" ? f.GymAccount : f.MemberAccount;
  const email = portal + "@example.test";
    const password = "First test password";
    const next = "Next test password";
    const profile = {
      email,
      password,
      name: "Account Test",
      city: "Pune",
      zone: "UTC",
    };
    f.inbox.rejectMail = true;
    await post("signup", { ...profile, password: "short" }).expect(400);
    await post("signup", { ...profile, admin: true }).expect(400);
    const signup = await post("signup", profile).expect(201);
    const original = await Account.findOne({ email }).select("+password");
    assert.ok(await bcrypt.compare(password, original.password));
    await post("signup", profile).expect(409);
    const other = portal === "gym" ? "users" : "gym";
    await post("login", { email, password }, other).expect(401);
    const legacy = await request(f.app)
      .post("/api/v1/login")
      .send({ email, password })
      .expect(portal === "users" ? 200 : 401);
    const forgot = () => post("forgot-password", { email }).expect(202);
    const failed = await forgot();
    const unknown = await post("forgot-password", {
      email: "unknown@example.test",
    }).expect(202);
    assert.deepEqual(failed.body, unknown.body);
    for (
      let i = 0;
      i < 100 &&
      (await Account.exists({ email, resetDigest: { $exists: true } }));
      i++
    )
      await delay(50);
    assert.equal(
      await Account.exists({ email, resetDigest: { $exists: true } }),
      null,
    );
    f.inbox.rejectMail = false;
    async function link() {
      const start = f.messages.length;
      await forgot();
      const mail = await f.message(
        email,
        "Reset your StreakBar password",
        start,
      );
      assert.match(mail.html, /Reset password<\/a>/);
      return new URL(mail.text.match(/https?:\/\/\S+/)[0]).hash.slice(1);
    }
    const expired = await link();
    const reset = (token, scope = portal) =>
      post("reset-password", { token, password: next }, scope);
    await Account.updateOne({ email }, { resetExpires: new Date(0) });
    await reset(expired).expect(400);
    const replaced = await link();
    const token = await link();
    await reset(replaced).expect(400);
    await reset(token, other).expect(400);
    await post("reset-password", { token, password: "short" }).expect(400);
    const pending = await Account.findOne({ email }).select("+resetDigest");
    assert.notEqual(pending.resetDigest, token);
    f.inbox.rejectMail = true;
    const race = await Promise.all([reset(token), reset(token)]);
    assert.deepEqual(race.map((r) => r.status).sort(), [200, 400]);
    f.inbox.rejectMail = false;
    for (const login of (portal === "users" ? [signup, legacy] : [signup])) {
      await request(f.app)
        .get("/api/v1/me")
        .set("Authorization", "Bearer " + login.body.token)
        .expect(401);
    }
    for (const scope of [portal, other])
      await post("session/refresh", {}, scope).expect(401);
    await post("login", { email, password }).expect(401);
    await post("login", { email, password: next }).expect(200);
    await post("session/refresh", {}).expect(200);
    const saved = await Account.findOne({ email }).select(
      "+password +resetDigest",
    );
    assert.ok(await bcrypt.compare(next, saved.password));
    assert.equal(saved.resetDigest, undefined);
    assert.equal(saved.id, original.id);
    assert.equal(saved.memberId, original.memberId);
  });
}
test("recovery requests are rate limited", async () => {
  let status;
  for (let i = 0; i <= 30 && status !== 429; i++) {
    status = (
      await request(f.app)
        .post("/api/v1/forgot-password")
        .send({ email: "absent@example.test" })
    ).status;
  }
  assert.equal(status, 429);
});

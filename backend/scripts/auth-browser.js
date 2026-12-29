const assert = require("node:assert/strict");
const http = require("node:http");
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright-core");
const { authFixture } = require("../tests/authFixture");

const root = path.resolve(__dirname, "../..");
const ports = { users: 43100, gym: 43101, admin: 43102 };
const origins = {
  users: "http://localhost:3000",
  gym: "http://localhost:3001",
  admin: "http://localhost:3002",
};
const apiOrigin = "http://localhost:5000";
const children = [];
async function startPortal(portal) {
  const cwd = path.join(root, portal);
  assert.ok(
    fs.existsSync(path.join(cwd, ".next/standalone/server.js")),
    "Build " + portal + " first",
  );
  const child = spawn(process.execPath, ["scripts/standalone.cjs", "start"], {
    cwd,
    env: {
      ...process.env,
      NODE_ENV: "production",
      PORT: String(ports[portal]),
      HOSTNAME: "127.0.0.1",
    },
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  children.push(child);
  await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(Error(portal + " startup timed out")),
      30000,
    );
    child.stderr.on("data", (chunk) => process.stderr.write(chunk));
    child.once("error", reject);
    child.once("exit", (code) => {
      clearTimeout(timer);
      reject(Error(portal + " exited: " + code));
    });
    child.stdout.on("data", (chunk) => {
      if (chunk.toString().includes("Ready")) {
        clearTimeout(timer);
        resolve();
      }
    });
  });
}

async function exercise(browser, fixture, portal) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  page.setDefaultTimeout(12000);
  const origin = origins[portal];
  const entry =
    origin + (portal === "gym" ? "/overview" : "/today?auth=signin");
  const Account = portal === "gym" ? fixture.GymAccount : fixture.MemberAccount;
  const email = "same@browser.test";
  const start = fixture.messages.length;
  const password = portal + " browser password ";
  const changed = portal + " changed password ";
  const button = (name) =>
    page.getByRole("button", { name, exact: true }).first();
  const input = (name) => page.locator('input[name="' + name + '"]');
  async function credentials(pass, address = email) {
    await input("email").fill(address);
    await input("password").fill(pass);
  }
  async function signup(fromHomepage = false, address = email) {
    if (fromHomepage)
      await page.getByRole("link", { name: "Get started" }).first().click();
    else await button("Create an account").click();
    await input("name").fill("Browser Tester");
    await credentials(password, address);
    await button("Create account").click();
  }
  async function login(pass) {
    await credentials(pass);
    await button("Sign in").click();
  }
  async function forgot() {
    const index = fixture.messages.length;
    await page.goto(origin + "/forgot-password");
    await input("email").fill(email);
    await button("Send reset link").click();
    await page
      .getByRole("status")
      .filter({ hasText: /check your inbox/i })
      .waitFor();
    const mail = await fixture.message(
      email,
      "Reset your StreakBar password",
      index,
    );
    const link = mail.text.match(/https?:\/\/\S+/)[0];
    assert.equal(new URL(link).origin, origin);
    assert.ok(mail.html.includes('href="' + link + '"'));
    return link;
  }
  async function reset(link) {
    await page.goto(link);
    await input("password").fill(changed);
    await input("confirm").fill(changed);
    await button("Change password").click();
  }
  await page.goto(portal === "users" ? origin : entry);
  await signup(portal === "users");
  {
    const dialog = page.locator("dialog.portal-tour[open]");
    const targets = portal === "users"
      ? ["Scan QR", "Today", "Visit calendar", "Workouts", "Muscle Map",
        "My Analytics", "My gym", "Discover gyms", "Diet plans", "Personal QR", "Account"]
      : ["Account", "Club details", "Location", "Plans", "Facilities", "Submit gym"];
    async function walk(steps = targets) {
      await dialog.waitFor();
      await button("Next").click();
      await button("Back").click();
      for (const target of steps) {
        await page.waitForFunction((id) => {
          const rect = (selector) => document.querySelector(selector)?.getBoundingClientRect();
          const b = rect('[data-tour-id="' + id + '"]');
          const r = rect(".tour-ring");
          const c = rect(".tour-card");
          return b && r && c && b.left >= 0 && b.top >= 0 &&
            b.right <= innerWidth && b.bottom <= innerHeight &&
            Math.abs(r.left + 4 - b.left) < 1 && Math.abs(r.top + 4 - b.top) < 1 &&
            c.left >= 0 && c.top >= 0 && c.right <= innerWidth && c.bottom <= innerHeight &&
            (c.right <= b.left || c.left >= b.right || c.bottom <= b.top || c.top >= b.bottom);
        }, target);
        await button(target === steps.at(-1) ? "Finish" : "Next").click();
      }
      await dialog.waitFor({ state: "detached" });
    }
    await walk();
    await button("Account").click();
    await button("Start tour").click();
    await page.setViewportSize({ width: 375, height: 667 });
    await walk();
    await page.setViewportSize({ width: 1280, height: 720 });
    for (const skip of [() => button("Skip tour").click(), () => page.keyboard.press("Escape")]) {
      await button("Account").click();
      await button("Start tour").click();
      await dialog.waitFor();
      await skip();
      await dialog.waitFor({ state: "detached" });
    }
    console.log(portal + " tour signup, replay, desktop and mobile positioning, skip and Escape passed");
    if (portal === "gym") {
      for (const [name, value] of Object.entries({
        name: "Tour gym", city: "Pune", locality: "Hills", address: "Test street",
        hours: "6am to 9pm", contact: "Test reception", plans: "Monthly", amenities: "Strength",
      })) await input(name).fill(value);
      await page.locator(".gp-pin-canvas.leaflet-container").click();
      await page.getByLabel(/Confirm pin/).check();
      await button("Submit gym for approval").click();
      const owner = ["Active gym", "Overview", "Membership Plans", "Enrollment", "Members",
        "Reception QR", "Workouts", "Muscle Map", "Diet Plans", "Reports", "Staff", "Account"];
      await walk(owner);
      await button("Account").click();
      await button("Start tour").click();
      await page.setViewportSize({ width: 375, height: 667 });
      await walk(owner);
      await page.setViewportSize({ width: 1280, height: 720 });
      const user = (await Account.findOne({ email })).id;
      for (const [role, path, pages] of [
        ["trainer", "assigned-members", ["Assigned members", "Workouts", "Muscle Map", "Diet Plans"]],
        ["receptionist", "overview", ["Overview", "Enrollment", "Members", "Reception QR"]],
        ["custom", "reports", ["Reports"]],
      ]) {
        const gym = await fixture.Gym.create({
          name: role, zone: "UTC", city: "Pune", staff: [{ user, role }], status: "approved",
        });
        await page.goto(origin + "/" + path + "?gym=" + gym.id);
        await button("Start tour").click();
        await walk(["Active gym", ...pages, "Replay"]);
      }
      console.log("Gym registration, owner, trainer, reception and custom role tours passed");
    }
  }
  await button("Sign out").waitFor();
  const original = await Account.findOne({ email });
  assert.ok(original.memberId);
  const club = await fixture.Gym.create({
    name: "Existing club",
    zone: "UTC",
    city: "Pune",
    staff: [{ user: original.id, role: "owner" }],
    status: "approved",
  });
  await fixture.message(email, "Welcome to StreakBar");
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  await button("Sign out").click();
  await page
    .getByRole("button", { name: /Create account|Sign in/i })
    .first()
    .waitFor();
  await page.goto(entry);
  await signup();
  await page
    .getByRole("alert")
    .filter({ hasText: /already exists/ })
    .waitFor();
  await button("Already registered? Sign in").click();
  await login("incorrect password");
  await page
    .getByRole("alert")
    .filter({ hasText: /check your email/i })
    .waitFor();
  await login(password);
  await button("Sign out").waitFor();
  await page.waitForTimeout(650);
  assert.equal(await page.locator(".portal-tour").count(), 0);
  const oldAccess = await page.evaluate(() =>
    sessionStorage.getItem("streakbar-session"),
  );
  // Exercise the actual forgot-password link in a signed-out browser.
  const fresh = await browser.newContext();
  const signin = await fresh.newPage();
  signin.on("pageerror", (error) => console.error(portal, error.message));
  await signin.goto(entry);
  await signin.getByRole("link", { name: "Forgot password?" }).click();
  await signin.waitForURL(origin + "/forgot-password");
  await signin.getByRole("heading", { name: /Forgot password/ }).waitFor();
  fixture.inbox.rejectMail = true;
  await signin.getByLabel("Email").fill(email);
  await signin.getByRole("button", { name: "Send reset link" }).click();
  try {
    await signin
      .getByRole("status")
      .filter({ hasText: /check your inbox/i })
      .waitFor({ timeout: 12000 });
  } catch (error) {
    console.error(portal, await signin.locator("body").innerText());
    throw error;
  }
  for (
    let i = 0;
    i < 100 &&
    (await Account.exists({ email, resetDigest: { $exists: true } }));
    i++
  )
    await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(
    await Account.exists({ email, resetDigest: { $exists: true } }),
    null,
  );
  fixture.inbox.rejectMail = false;
  await fresh.close();
  const expired = await forgot();
  await Account.updateOne({ email }, { resetExpires: new Date(0) });
  await reset(expired);
  await page
    .getByRole("alert")
    .filter({ hasText: /expired/ })
    .waitFor();
  const valid = await forgot();
  await reset(valid);
  await page.getByText(/password changed\. sign in/i).waitFor();
  await fixture.message(email, "Your StreakBar password was changed");
  await reset(valid);
  await page
    .getByRole("alert")
    .filter({ hasText: /already been used/ })
    .waitFor();
  const apiStatus = (route, token) =>
    page.evaluate(
      async ({ url, token }) =>
        (
          await fetch(url, {
            headers: token ? { Authorization: "Bearer " + token } : {},
          })
        ).status,
      { url: apiOrigin + "/api/v1" + route, token },
    );
  assert.equal(await apiStatus("/me", oldAccess), 401);
  assert.equal(await apiStatus("/me"), 401);
  await page.getByRole("link", { name: "Back to sign in" }).click();
  await login(password);
  await page
    .getByRole("alert")
    .filter({ hasText: /check your email/i })
    .waitFor();
  await login(changed);
  await button("Sign out").waitFor();
  const access = await page.evaluate(() =>
    sessionStorage.getItem("streakbar-session"),
  );
  assert.equal(await apiStatus("/gyms/unrelated/dashboard", access), 403);
  assert.equal(
    await apiStatus("/gyms/" + club.id + "/dashboard", access),
    portal === "gym" ? 200 : 403,
  );
  if (portal === "gym") {
    const member = await fixture.MemberAccount.findOne({ email });
    assert.notEqual(member.id, original.id);
    const post = (path, body) =>
      page.evaluate(
        async ({ url, body }) => {
          const response = await fetch(url, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-Streakbar-Portal": "gym",
              Authorization:
                "Bearer " + sessionStorage.getItem("streakbar-session"),
            },
            body: JSON.stringify(body),
          });
          const result = await response.json();
          if (!response.ok) throw Error(result.error);
          return result;
        },
        { url: apiOrigin + "/api/v1" + path, body },
      );
    const day = new Date().toISOString().slice(0, 10);
    const plan = await post("/gyms/" + club.id + "/plans", {
      name: "Test plan",
      price: 120,
      currency: "INR",
      duration: 7,
      unit: "days",
    });
    await post("/gyms/" + club.id + "/enroll", {
      userId: member.memberId,
      start: day,
      planId: plan.id,
      fullName: "Browser Tester",
      address: "Test address",
      phone: "8888888888",
    });
    const trainee = await ctx.newPage();
    await trainee.goto(origins.users + "/my-gym?auth=signin");
    await trainee.locator("input[name=email]").fill(email);
    await trainee
      .locator("input[name=password]")
      .fill("users changed password ");
    await trainee.getByRole("button", { name: "Sign in", exact: true }).click();
    const accepted = trainee.waitForResponse(
      (r) => r.url().includes("/requests/") && r.status() === 200,
    );
    await trainee.getByRole("button", { name: "Accept", exact: true }).click();
    await accepted;
    const template = await post("/templates/" + club.id, {
      name: "Independent strength",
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
          day: new Date(day).getUTCDay(),
          items: [{ name: "Squat", sets: 2, reps: 8 }],
        },
      ],
      status: "published",
    });
    await post("/templates/" + club.id + "/" + template._id + "/assign", {
      user: member.id,
      effective: day,
    });
    await trainee.goto(origins.users + "/workouts");
    await trainee
      .getByText(/Independent strength/)
      .first()
      .waitFor();
    assert.ok(
      await fixture.Link.exists({
        user: member.id,
        gym: club.id,
        "periods.state": "accepted",
      }),
    );
    assert.ok(
      await fixture.Assignment.exists({ user: member.id, gym: club.id }),
    );
    console.log(
      "Same-email owner enrollment, member acceptance and workout delivery passed",
    );
  }
  await button("Sign out").click();
  await input("email").waitFor();
  assert.equal(await apiStatus("/me", access), 401);
  const saved = await Account.findOne({ email });
  assert.equal(original.memberId, saved.memberId);
  assert.equal(original.id, saved.id);
  assert.equal(
    fixture.messages.slice(start).filter((m) => m.to.value[0].address === email)
      .length,
    4,
  );
  if (portal === "gym") {
    const address = "first-trainer@browser.test";
    await page.goto(entry);
    await signup(false, address);
    await button("Skip tour").click();
    const trainer = await Account.findOne({ email: address });
    await fixture.Gym.updateOne(
      { _id: club.id },
      { $push: { invites: { user: trainer.id, role: "trainer" } } },
    );
    await page.reload();
    await button("Start tour").click();
    await page.getByRole("heading", { name: "Join your team" }).waitFor();
    await button("Skip tour").click();
    await button("Accept invitation").click();
    await page.getByRole("heading", { name: "Your gym workspace" }).waitFor();
    await button("Next").click();
    await page.locator("#tour-title").filter({ hasText: "Assigned members" }).waitFor();
    await button("Skip tour").click();
    await button("Sign out").click();
    await input("email").waitFor();
    console.log("First invitation and automatic trainer tour passed");
  }
  await ctx.close();
  console.log(portal + " browser authentication flows passed");
}

async function main() {
  Object.assign(process.env, {
    USER_PORTAL_URL: origins.users,
    GYM_PORTAL_URL: origins.gym,
    ADMIN_PORTAL_URL: origins.admin,
    ORIGINS: Object.values(origins).join(","),
  });
  const f = await authFixture();
  // Route the production bundles' localhost URLs exclusively to isolated test services.
  const proxy = http.createServer((req, res) => {
    const url = new URL(req.url, apiOrigin);
    req.url = url.pathname + url.search;
    if (url.origin === apiOrigin) return f.app(req, res);
    const portal = Object.keys(origins).find(
      (key) => origins[key] === url.origin,
    );
    if (!portal) {
      res.writeHead(403).end();
      return;
    }
    const upstream = http.request(
      {
        hostname: "127.0.0.1",
        port: ports[portal],
        method: req.method,
        path: req.url,
        headers: req.headers,
      },
      (response) => {
        res.writeHead(response.statusCode, response.headers);
        response.pipe(res);
      },
    );
    upstream.on("error", () => {
      if (res.headersSent) res.destroy();
      else res.writeHead(502).end();
    });
    req.pipe(upstream);
  });
  proxy.on("connect", (_, socket) => socket.destroy());
  let browser;
  try {
    await Promise.all(Object.keys(ports).map(startPortal));
    await new Promise((resolve) => proxy.listen(0, "127.0.0.1", resolve));
    browser = await chromium.launch({
      channel: process.env.CHROME_BIN ? undefined : "chrome",
      executablePath: process.env.CHROME_BIN,
      proxy: {
        server: "http://127.0.0.1:" + proxy.address().port,
        bypass: "<-loopback>",
      },
    });
    for (const portal of ["users", "gym"]) await exercise(browser, f, portal);
    const admin = await require("../services/identity").createUser(
      {
        name: "Portal Admin",
        email: "admin@browser.test",
        password: "Administrative password",
        city: "Pune",
        zone: "UTC",
      },
      "admin",
    );
    const page = await browser.newPage();
    await page.goto(origins.admin + "/overview");
    await page.getByLabel("Email", { exact: true }).fill(admin.email);
    await page
      .getByLabel("Password", { exact: true })
      .fill("Administrative password");
    const dashboard = page.waitForResponse(
      (r) => r.url() === apiOrigin + "/api/v1/admin" && r.status() === 200,
    );
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    const { users } = await (await dashboard).json();
    assert.equal(users.length, 1);
    await page.getByRole("button", { name: "Pricing", exact: true }).click();
    await page.waitForURL(origins.admin + "/pricing");
    const plans = page.getByRole("region", { name: "Gym subscription plans" })
      .getByRole("article");
    await plans.first().waitFor();
    assert.equal(await plans.count(), 2);
    assert.match(await plans.first().innerText(), /1 month[\s\S]*₹1,399/i);
    assert.match(await plans.last().innerText(), /3 months[\s\S]*₹3,000/i);
    assert.equal(await plans.getByRole("listitem").count(), 8);
    for (const width of [1440, 375]) {
      await page.setViewportSize({ width, height: 820 });
      const [monthly, quarterly] = await plans.evaluateAll((cards) =>
        cards.map((card) => card.getBoundingClientRect().toJSON()),
      );
      assert.ok(monthly.left >= 0 && quarterly.right <= width);
      assert.ok(width === 375 ? monthly.bottom < quarterly.top : monthly.right < quarterly.left);
    }
    await page.setViewportSize({ width: 1280, height: 720 });
    console.log("Admin pricing cards passed on desktop and mobile");
    await page.goto(origins.admin + "/account");
    const form = page
      .locator("form")
      .filter({ hasText: "Create administrator" });
    await form.locator("input[name=name]").fill("New Admin");
    await form.locator("input[name=email]").fill("same@browser.test");
    await form
      .locator("input[name=password]")
      .fill("Independent administrator password");
    await form.locator("input[name=city]").fill("Pune");
    const created = page.waitForResponse(
      (r) => r.url().endsWith("/admin/accounts") && r.status() === 201,
    );
    await form.getByRole("button").click();
    await created;
    assert.ok(await f.AdminAccount.exists({ email: "same@browser.test" }));
    await page
      .getByRole("button", { name: "Sign out", exact: true })
      .first()
      .click();
    await page.getByLabel("Email", { exact: true }).waitFor();
    await page.getByRole("link", { name: "Forgot password?" }).click();
    await page.waitForURL(origins.admin + "/forgot-password");
    const start = f.messages.length;
    await page.locator("input[name=email]").fill("same@browser.test");
    await page.getByRole("button", { name: "Send reset link" }).click();
    const mail = await f.message(
      "same@browser.test",
      "Reset your StreakBar password",
      start,
    );
    const link = mail.text.match(/https?:\/\/\S+/)[0];
    assert.equal(new URL(link).origin, origins.admin);
    await page.goto(link);
    await page
      .locator("input[name=password]")
      .fill("New administrative password");
    await page
      .locator("input[name=confirm]")
      .fill("New administrative password");
    await page.getByRole("button", { name: "Change password" }).click();
    await page.getByText(/password changed\. sign in/i).waitFor();
    await page.getByRole("link", { name: "Back to sign in" }).click();
    await page.locator("input[name=email]").fill("same@browser.test");
    await page
      .locator("input[name=password]")
      .fill("New administrative password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page
      .getByRole("button", { name: "Sign out", exact: true })
      .first()
      .waitFor();
    console.log("admin browser authentication and account directory passed");
  } finally {
    await browser?.close();
    proxy.closeAllConnections();
    await new Promise((resolve) => proxy.close(resolve));
    for (const child of children) child.kill();
    await f.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

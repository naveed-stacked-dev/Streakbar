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
  const email = portal + "@browser.test";
  const password = " browser password ";
  const changed = " changed password ";
  const button = (name) =>
    page.getByRole("button", { name, exact: true }).first();
  const input = (name) => page.locator('input[name="' + name + '"]');
  async function credentials(pass) {
    await input("email").fill(email);
    await input("password").fill(pass);
  }
  async function signup(fromHomepage = false) {
    if (fromHomepage)
      await page.getByRole("link", { name: "Get started" }).first().click();
    else await button("Create an account").click();
    await input("name").fill("Browser Tester");
    await credentials(password);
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
    await page.getByText(/check your inbox/i).waitFor();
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
  await page.getByRole("button", { name: /Create account|Sign in/i }).first().waitFor();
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
  const oldAccess = await page.evaluate(() =>
    sessionStorage.getItem("streakbar-session"),
  );
  // Exercise the actual forgot-password link in a signed-out browser.
  const fresh = await browser.newContext();
  const signin = await fresh.newPage();
  signin.on("pageerror", error => console.error(portal, error.message));
  await signin.goto(entry);
  await signin.getByRole("link", { name: "Forgot password?" }).click();
  await signin.waitForURL(origin + "/forgot-password");
  await signin.getByRole("heading", { name: /Forgot password/ }).waitFor();
  fixture.inbox.rejectMail = true;
  await signin.getByLabel("Email").fill(email);
  await signin.getByRole("button", { name: "Send reset link" }).click();
  try {
    await signin.getByText(/check your inbox/i).waitFor({ timeout: 12000 });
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
  await button("Sign out").click();
  await input("email").waitFor();
  assert.equal(await apiStatus("/me", access), 401);
  const saved = await Account.findOne({ email });
  assert.equal(original.memberId, saved.memberId);
  assert.equal(original.id, saved.id);
  assert.equal(fixture.messages.filter(m => m.to.value[0].address === email).length, 4);
  await ctx.close();
  console.log(portal + " browser authentication flows passed");
}

async function main() {
  Object.assign(process.env, {
    USER_PORTAL_URL: origins.users,
    GYM_PORTAL_URL: origins.gym,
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
    const admin = await require("../services/identity").createUser({
      name: "Portal Admin", email: "admin@browser.test", password: "Administrative password",
      city: "Pune", zone: "UTC",
    }, "admin");
    const page = await browser.newPage();
    await page.goto(origins.admin + "/overview");
    await page.getByLabel("Email", { exact: true }).fill(admin.email);
    await page.getByLabel("Password", { exact: true }).fill("Administrative password");
    const dashboard = page.waitForResponse(r => r.url() === apiOrigin + "/api/v1/admin" && r.status() === 200);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    const { users } = await (await dashboard).json();
    assert.equal(users.length, 3);
    await page.getByRole("button", { name: "Sign out", exact: true }).first().click();
    await page.getByLabel("Email", { exact: true }).waitFor();
    console.log("admin browser authentication and account directory passed");
  } finally {
    await browser?.close();
    proxy.closeAllConnections();
    await new Promise(resolve => proxy.close(resolve));
    for (const child of children) child.kill();
    await f.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

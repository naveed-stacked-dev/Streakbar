// Run from the mobile directory while the local Users website and MongoDB are up.
const http = require("node:http");
const path = require("node:path");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { authFixture } = require("../../backend/tests/authFixture");
const { chromium } = require("../../backend/node_modules/playwright-core");

async function run() {
  const fixture = await authFixture();
  const email = "member@mobile.example.test";
  let club;
  let seeded;
  async function seedMembership() {
    const member = await fixture.MemberAccount.findOne({ email });
    const owner = { gym: club.id, user: member.id };
    const period = {
      start: "2020-01-01",
      end: "2099-12-31",
      state: "pending",
      plan: "Training",
    };
    await fixture.Link.create({
      ...owner,
      periods: [
        { ...period, id: "accept" },
        { ...period, id: "decline" },
      ],
    });
    const schedule = Array.from({ length: 7 }, (_, day) => ({
      day,
      items: [{ name: "Row", sets: 3 }],
    }));
    await fixture.Assignment.create({
      ...owner,
      effective: period.start,
      content: { kind: "workout", name: "Assigned routine", schedule },
    });
    await fixture.Assignment.create({
      ...owner,
      effective: period.start,
      content: {
        kind: "diet",
        name: "Assigned menu",
        meals: [{ name: "Lunch", portion: "1 bowl" }],
      },
    });
  }
  const server = http.createServer(async (req, res) => {
    if (req.url === "/api/v1/me") await (seeded ??= seedMembership());
    fixture.app(req, res);
  });
  let browser;
  try {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const base = "http://127.0.0.1:" + server.address().port + "/api/v1";
    const gymPassword = "Separate gym password!";
    async function gym(path, data) {
      const response = await fetch(base + path, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Streakbar-Portal": "gym",
        },
        body: JSON.stringify(data),
      });
      assert.ok(
        response.ok,
        "Gym fixture " + path + " returned " + response.status,
      );
      return response;
    }
    const registration = await gym("/signup", {
      name: "Gym owner",
      email,
      password: gymPassword,
      zone: "UTC",
      city: "Pune",
    });
    const gymCookie = registration.headers.get("set-cookie").split(";")[0];
    club = await fixture.Gym.create({
      name: "Member smoke club",
      zone: "UTC",
      city: "Pune",
      status: "approved",
      amenities: ["Weights"],
      pin: { latitude: 18.52, longitude: 73.85 },
    });
    browser = await chromium.launch({
      channel: process.env.CHROME_BIN ? undefined : "chrome",
      executablePath: process.env.CHROME_BIN,
    });
    const child =
      process.platform === "win32"
        ? spawn(
            "cmd.exe",
            [
              "/d",
              "/c",
              "flutter",
              "test",
              "--no-pub",
              "--dart-define=SMOKE_API=" + base,
              "test/backend_smoke_test.dart",
            ],
            {
              stdio: "inherit",
              windowsHide: true,
              cwd: path.join(__dirname, ".."),
            },
          )
        : spawn(
            "flutter",
            [
              "test",
              "--no-pub",
              "--dart-define=SMOKE_API=" + base,
              "test/backend_smoke_test.dart",
            ],
            { stdio: "inherit", cwd: path.join(__dirname, "..") },
          );
    const finished = once(child, "exit").then(([code]) =>
      assert.equal(code, 0),
    );
    const reset = async () => {
      const deadline = Date.now() + 120000;
      let mail;
      while (Date.now() < deadline && !mail) {
        mail = fixture.messages.find(
          (m) => m.subject === "Reset your StreakBar password",
        );
        if (!mail) await new Promise((r) => setTimeout(r, 150));
      }
      assert.ok(mail, "Mobile forgot-password email arrived");
      const link = new URL(mail.text.match(/https?:\/\/\S+/)[0]);
      assert.equal(link.pathname, "/reset-password");
      const page = await browser.newPage();
      await page.route("**/api/v1/reset-password", async (route) => {
        // Route the existing Users reset page to the disposable instance.
        const response = await route.fetch({ url: base + "/reset-password" });
        await route.fulfill({ response });
      });
      await page.goto(link.href);
      await page.locator("[name=password]").fill("Changed mobile password!");
      await page.locator("[name=confirm]").fill("Changed mobile password!");
      await page
        .getByRole("button", { name: "Change password", exact: true })
        .click();
      await page.getByText(/password changed\. sign in/i).waitFor();
    };
    await Promise.all([finished, reset()]);
    await gym("/login", { email, password: gymPassword });
    const refresh = await fetch(base + "/session/refresh", {
      method: "POST",
      headers: { "X-Streakbar-Portal": "gym", Cookie: gymCookie },
    });
    assert.equal(refresh.status, 200);
    console.log(
      "Member web password reset and independent gym credentials/session verified.",
    );
  } finally {
    await browser?.close();
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
    await fixture.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exit(1);
});

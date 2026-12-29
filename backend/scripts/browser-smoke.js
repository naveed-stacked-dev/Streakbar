require("dotenv").config();
const { chromium } = require("playwright-core"),
  mongoose = require("mongoose"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  { randomUUID } = require("node:crypto");
const {
  MemberAccount,
  GymAccount,
  Gym,
  Link,
  Visit,
  Day,
  Workout,
  Location,
  Note,
  Diet,
  Template,
  Assignment,
} = require("../models");
const runId = randomUUID().slice(0, 8),
  name = "Browser Club " + runId,
  created = [],
  password = "Browser-test-12345",
  api = "http://localhost:5000/api/v1";
let browser;
const ids = {};
async function signup(role) {
  const email = role + "-" + runId + "@streakbar.test";
  const portal = role === "member" ? "users" : "gym";
  const r = await fetch(api + "/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Streakbar-Portal": portal },
    body: JSON.stringify({
      name: "Browser " + role,
      email,
      password,
      zone: "Asia/Kolkata",
      city: "Hyderabad",
    }),
  });
  assert.equal(r.status, 201);
  const u = await (portal === "users" ? MemberAccount : GymAccount).findOne({ email });
  created.push(u.id);
  ids[role] = u;
  return email;
}
async function page(port, mobile = false) {
  const ctx = await browser.newContext({
    geolocation: { latitude: 17, longitude: 78, accuracy: 5 },
    permissions: ["geolocation"],
    viewport: mobile
      ? { width: 393, height: 852 }
      : { width: 1440, height: 1000 },
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(20000);
  await p.addInitScript(() => sessionStorage.setItem("signed-out", "1"));
  await p.goto("http://localhost:" + port + (port === 3000 ? "/today?auth=signin" : ""));
  return p;
}
async function login(p, email, pass = password, retry = true) {
  await p.getByLabel("Email", { exact: true }).fill(email);
  await p.getByLabel("Password", { exact: true }).fill(pass);
  await p.getByRole("button", { name: "Sign in", exact: true }).click();
  await p.locator(".shell, .auth [role=alert]").first().waitFor();
  if (await p.locator(".auth [role=alert]").isVisible()) {
    const message = await p.locator(".auth [role=alert]").innerText();
    if (retry && message.includes("Unable to reach the API")) {
      await p.reload();
      return login(p, email, pass, false);
    }
    throw new Error(message);
  }
}
const button = (p, name) =>
  p.getByRole("button", { name, exact: true }).first().click();
async function qr(p) {
  const data = await p.locator("img.qr").getAttribute("src");
  const { PNG } = require("../../users/node_modules/pngjs"),
    decode = require("../../users/node_modules/jsqr"),
    png = PNG.sync.read(Buffer.from(data.split(",")[1], "base64"));
  return decode(new Uint8ClampedArray(png.data), png.width, png.height).data;
}
async function cameraScan(u, image) {
  await u.evaluate(async (data) => {
    const img = new Image();
    img.src = data;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 480;
    canvas.height = 480;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    navigator.mediaDevices.getUserMedia = async () => {
      const stream = canvas.captureStream(8);
      ctx.drawImage(img, 0, 0, 480, 480);
      setTimeout(() => ctx.drawImage(img, 0, 0, 480, 480), 100);
      return stream;
    };
  }, image);
  await button(u, "Scan QR");
  await u.getByText("Confirm your visit at this location.").waitFor();
}
async function run() {
  if (process.env.NODE_ENV === "production")
    throw Error("Local seeded demo required.");
  await require("../services/connect")(
    process.env.MONGO_URI || "mongodb://127.0.0.1:27017/streakbar",
  );
  browser = await chromium.launch({
    headless: true,
    executablePath:
      process.env.BROWSER_PATH ||
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
    args: ["--no-first-run"],
  });
  const demo = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  await demo.addInitScript(() => sessionStorage.setItem("signed-out", "1"));
  await demo.goto("http://localhost:3000/today?auth=signin");
  await login(demo, "member@streakbar.test", "StreakbarDemo1!");
  await demo.getByRole("heading", { name: "Visit calendar" }).waitFor();
  const folder = path.resolve(__dirname, "../../.runtime");
  fs.mkdirSync(folder, { recursive: true });
  await demo.screenshot({
    path: path.join(folder, "member-dashboard.png"),
    fullPage: true,
  });
  const ownerEmail = await signup("owner"),
    memberEmail = await signup("member");
  const o = await page(3001),
    u = await page(3000, true),
    a = await page(3002);
  await login(o, ownerEmail);
  await o.getByLabel("Name", { exact: true }).fill(name);
  for (const [label, value] of Object.entries({
    City: "Hyderabad",
    Locality: "Hills",
    Address: "Test street",
    Hours: "06:00–22:00",
    Contact: "desk@example.test",
    "Plans (comma separated)": "Monthly",
    "Facilities (comma separated)": "Strength",
  }))
    await o.getByLabel(label, { exact: true }).fill(value);
  await button(o, "Use current location");
  await o.getByLabel(/Confirm pin/).check();
  await button(o, "Submit gym for approval");
  await button(o, "Skip tour");
  await button(o, "Overview");
  await o.getByRole("heading", { name: "Overview" }).waitFor();
  assert.ok(await Gym.exists({ name }));
  await login(a, "admin@streakbar.test", "StreakbarDemo1!");
  await a.getByLabel("Search records").fill(name);
  await button(a, "Details");
  await button(a, "Approve listing");
  await a.getByRole("button", { name: "Copy Gym ID", exact: false }).waitFor();
  console.log("Admin approved new owner listing");
  await button(o, "Membership Plans");
  await button(o, "Create Plan");
  await o.getByLabel("Plan name", { exact: true }).fill("Monthly access");
  await o.getByLabel("Price (INR)", { exact: true }).fill("99");

  await button(o, "Save plan");
  await o.getByText("Plan saved.", { exact: true }).waitFor();
  await button(o, "Enrollment");
  await o.getByLabel("Request type").selectOption("userId");
  await o
    .getByLabel("Global user ID", { exact: true })
    .first()
    .fill(ids.member.memberId);
  await button(o, "Look up member");
  await o.getByText("Browser member", { exact: true }).waitFor();
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  await o.getByLabel("Start date").fill(day);
  assert.equal(
    await o.getByLabel("Enrollment full name").inputValue(),
    "Browser member",
  );
  await o.getByLabel("Enrollment full name").fill("Test Member");
  await o.getByLabel("Member address").fill("12 Hill Road");
  await o.getByLabel("Enrollment phone").fill("9876543210");
  await button(o, "Send request");
  await o.getByText("Request sent for member approval.").waitFor();
  await login(u, memberEmail);
  await button(u, "Open navigation");
  await button(u, "My gym");
  await button(u, "Accept");
  await u.getByText(/active · 1 day remaining/).waitFor();
  console.log("Member accepted front-desk enrollment on mobile viewport");
  await button(o, "Reception QR");
  await o.locator("img.qr").waitFor();
  await button(u, "Open navigation");
  await button(u, "Today");
  await cameraScan(u, await o.locator("img.qr").getAttribute("src"));
  await button(u, "Confirm check-in");
  await u.getByRole("heading", { name: "Checked in" }).waitFor();
  await button(u, "Done");
  await u.getByRole("button", { name: day + " visit", exact: true }).waitFor();
  await button(u, "Add exercise");
  await u.getByLabel("Exercise", { exact: true }).fill("Test press");
  await u
    .getByRole("dialog")
    .getByRole("button", { name: "Add exercise" })
    .click();
  await button(u, "Complete Test press");
  await u.getByRole("button", { name: "Undo Test press" }).waitFor();
  await button(u, "Open navigation");
  await button(u, "Sign out");
  await login(u, memberEmail);
  await u.getByRole("button", { name: "Undo Test press" }).waitFor();
  assert.equal(
    await u.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    true,
  );
  await button(o, "Overview");
  await o
    .getByText("Browser member · " + day, { exact: false })
    .first()
    .waitFor();
  console.log(
    "Decoded reception QR, confirmed visit, calendar and gym analytics; checklist persisted across sign-in",
  );

  await button(u, "Open navigation");
  await button(u, "Personal QR");
  await u.getByLabel("Location name").fill("Home studio");
  await button(u, "Use current location");
  await u.getByLabel(/Confirm pin/).check();
  await button(u, "Create personal QR");
  await button(u, "Open QR");
  const personalCode = await u.locator("dialog strong").innerText();
  const personalImage = await u.locator("img.qr").getAttribute("src");
  await u.emulateMedia({ media: "print" });
  assert.ok(await u.locator("img.qr").isVisible());
  assert.equal(await u.getByText("Print QR").isVisible(), false);
  const print = await u.pdf({ format: "A4" });
  assert.ok(print.length > 1000);
  await u.emulateMedia({ media: "screen" });
  await button(u, "Close");
  await button(u, "Open navigation");
  await button(u, "Today");
  await cameraScan(u, personalImage);
  await button(u, "Confirm check-in");
  await u
    .getByText(/Personal check-in · Home studio/)
    .first()
    .waitFor();
  await button(u, "Done");
  console.log(
    "Browser camera decoder read a synthetic video stream and confirmed a personal check-in",
  );
  await button(o, "Reception QR");
  for (const code of [
    await o.locator(".printQR strong").innerText(),
    personalCode,
  ]) {
    await button(u, "Scan QR");
    await u.getByLabel("Attendance code").fill(code);
    await button(u, "Confirm check-in");
    await button(u, "Done");
  }
  await memberPage("My gym");
  await button(u, name);
  await u.locator(".gymDetail .gymMarker").waitFor();
  await button(u, "Back to directory");
  await u.getByText(/km$/).first().waitFor();
  await memberPage("Diet plans");
  await button(u, "Create diet plan");
  await u.getByLabel("Plan name").fill("Training breakfast");
  await u.getByLabel("Meal", { exact: true }).fill("Breakfast");
  await u.getByLabel("Food", { exact: true }).fill("Oats");
  await u.getByLabel("Quantity and unit").fill("50 g");
  await u.getByLabel("kcal", { exact: true }).fill("190");
  await button(u, "Save diet plan");
  await u.getByRole("heading", { name: "Training breakfast" }).waitFor();
  await memberPage("Today");
  await u.getByRole("heading", { name: "Training breakfast" }).waitFor();
  const trainerEmail = await signup("trainer");
  await button(o, "Staff");
  await o.getByLabel("Registered email").fill(trainerEmail);
  await button(o, "Send invitation");
  const t = await page(3001);
  await login(t, trainerEmail);
  await button(t, "Accept invitation");
  await button(t, "Skip tour");
  await t.getByRole("heading", { name: "Assigned roster" }).waitFor();
  await button(o, "Members");
  await o.locator("summary").filter({ hasText: "Browser member" }).click();
  await o.getByLabel("Trainer", { exact: true }).selectOption(ids.trainer.id);
  await button(o, "Assign trainer");
  await o.getByText("Trainer assigned.", { exact: true }).waitFor();
  await t.reload();
  await t.getByLabel("Name or member ID").fill("Browser member");
  await t.getByLabel("Effective date").fill(day);
  await t
    .getByLabel("Meals and portions", { exact: false })
    .fill("Lunch | One rice bowl");
  await t.getByLabel("Notes", { exact: true }).fill("Published browser plan");
  await t.getByLabel("Visibility").selectOption("Published");
  await button(t, "Save plan version");
  await t.getByText("Plan version saved.", { exact: true }).waitFor();
  await button(t, "Edit version");
  await t.getByLabel("Notes", { exact: true }).fill("Private draft");
  await t.getByLabel("Visibility").selectOption("Draft");
  await button(t, "Save plan version");
  await t.getByText(day + " · Draft", { exact: true }).waitFor();
  await button(u, "Open navigation");
  await button(u, "Diet plans");
  await u.getByText("Published browser plan", { exact: true }).waitFor();
  assert.equal(await u.getByText("Private draft", { exact: true }).count(), 0);
  console.log(
    "Staff invitation, trainer assignment, published diet and private draft verified across portals",
  );
  await button(t, "Diet Plans");
  await t.getByLabel("Name", { exact: true }).fill("Assigned breakfast");
  await t.getByLabel("Description", { exact: true }).fill("Training day meal");
  await t.getByLabel("Meal", { exact: true }).fill("Breakfast");
  await t.getByLabel("Food", { exact: true }).fill("Banana");
  await t.getByLabel("Quantity and unit").fill("100 g");
  await t.getByLabel("kcal", { exact: true }).fill("89");
  await t.locator('select[name="status"]').selectOption("published");
  await button(t, "Save template");
  await t
    .getByLabel("Edit template")
    .selectOption({ label: "Assigned breakfast · published" });
  await t.getByLabel("Effective date").fill(day);
  await button(t, "Assign template");
  await t.getByText(/Browser member · Assigned breakfast · /).waitFor();
  await memberPage("Today");
  await u.getByRole("heading", { name: "Assigned breakfast" }).waitFor();
  await button(t, "Workouts");
  await button(t, "Create workout");
  await t.getByLabel("Workout name").fill("Browser strength");
  await button(t, "Add exercise");
  const exercise = t.locator("dialog");
  await exercise.getByLabel("Exercise", { exact: true }).fill("Test squat");
  await exercise.getByLabel("Sets").fill("2");
  await exercise.getByLabel("Reps").fill("8");
  await button(exercise, "Add exercise");
  await button(t, "Save workout");
  await button(t, "Assign");
  await t.getByRole("checkbox", { name: /Browser member/ }).check();
  await button(t, "Assign workout (1)");
  await t.getByText("1 assigned", { exact: true }).waitFor();
  await button(u, "Notifications");
  await u
    .getByText("Training plan assigned", { exact: true })
    .first()
    .waitFor();
  await button(u, "Mark all as read");
  await u
    .getByRole("button", { name: "Mark as read", exact: true })
    .first()
    .waitFor({ state: "detached" });
  await button(u, "Close");
  await button(u, "Open navigation");
  await button(u, "Workouts");
  await button(u, "Use assigned workout for Today");
  await u.getByText("Current Today source", { exact: true }).waitFor();
  await button(u, "Open navigation");
  await button(u, "Today");
  await u
    .getByRole("button", { name: "Complete Test squat", exact: true })
    .waitFor();

  async function memberPage(label) {
    await button(u, "Open navigation");
    await button(u, label);
  }
  await u
    .getByRole("button", { name: "Undo Test press", exact: true })
    .waitFor();
  const testRows = [
    { id: randomUUID(), name: "Cable row", sets: 3, reps: 9 },
    { id: randomUUID(), name: "Cable row", sets: 2, reps: 6 },
  ];
  await Workout.updateOne(
    { user: ids.member.id, day: new Date(day + "T12:00Z").getUTCDay() },
    { $set: { items: testRows } },
    { upsert: true },
  );
  await memberPage("Workouts");
  await button(u, "Use personal workout for Today");
  await u.getByText("Personal checklist restored.", { exact: true }).waitFor();
  await button(u, "View today’s workout");
  await u
    .getByRole("button", { name: "Undo Test press", exact: true })
    .waitFor();
  for (let n = 0; n < 2; n++) {
    await u
      .getByRole("button", { name: "Remove Cable row from Today", exact: true })
      .first()
      .click();
    await u.waitForFunction(
      (n) =>
        document.querySelectorAll('[aria-label="Remove Cable row from Today"]')
          .length === n,
      1 - n,
    );
  }
  await button(u, "Remove Test press from Today");
  await u.reload();
  await u.getByText(/Your checklist is empty/).waitFor();
  await memberPage("Workouts");
  await button(u, "Use personal workout for Today");
  await u.getByText("Personal checklist restored.", { exact: true }).waitFor();
  await button(u, "View today’s workout");
  await u.reload();
  await u.getByText("3 sets · 9 reps", { exact: true }).waitFor();
  await u.screenshot({
    path: path.join(folder, "restored-workout.png"),
    fullPage: true,
  });
  assert.equal(
    await u
      .getByRole("button", { name: "Complete Cable row", exact: true })
      .count(),
    2,
  );
  for (const remaining of [1, 0]) {
    await button(u, "Remove Cable row from Today");
    await u.waitForFunction(
      (n) =>
        document.querySelectorAll('[aria-label="Remove Cable row from Today"]')
          .length === n,
      remaining,
    );
  }
  await memberPage("Workouts");
  await u
    .getByRole("button", { name: "Add to Today", exact: true })
    .last()
    .click();
  await u.getByText("Added to Today.", { exact: true }).waitFor();
  await button(u, "View today’s workout");
  await u.reload();
  await u.getByText("2 sets · 6 reps", { exact: true }).waitFor();
  assert.equal(
    await u
      .getByRole("button", { name: "Complete Cable row", exact: true })
      .count(),
    1,
  );
  await memberPage("Workouts");
  await button(u, "Use personal workout for Today");
  await u.getByText("Personal checklist restored.", { exact: true }).waitFor();
  await button(u, "View today’s workout");
  await u.reload();
  await u.getByText("3 sets · 9 reps", { exact: true }).waitFor();
  assert.equal(
    await u
      .getByRole("button", { name: "Complete Cable row", exact: true })
      .count(),
    2,
  );
  console.log(
    "Daily custom progress, explicit restoration, repeated exercises, row addition and reload verified",
  );
  await a.reload();
  const exportResponse = a.waitForResponse((r) => r.url().includes("/export"));
  const downloadEvent = a.waitForEvent("download", { timeout: 60000 });
  await button(a, "Download Excel workbook");
  const exported = await exportResponse;
  assert.equal(exported.status(), 200, "Gym workbook export failed");
  const download = await downloadEvent;
  const workbook = new (require("exceljs").Workbook)();
  await workbook.xlsx.readFile(await download.path());
  assert.ok(workbook.getWorksheet("Profile"));
  assert.ok(workbook.getWorksheet("memberships").rowCount > 1);
  console.log(
    "Reusable workout assignment, Today source, notification reads and admin Excel download verified",
  );
}
run()
  .catch((e) => {
    console.error(e.stack);
    process.exitCode = 1;
  })
  .finally(async () => {
    await browser?.close();
    if (mongoose.connection.readyState === 1) {
      for (const model of [Link, Visit, Day, Workout, Location, Note, Diet])
        await model.deleteMany({ user: { $in: created } });
      const club = await Gym.findOne({ name, "staff.user": { $in: created } });
      if (club) {
        await Template.deleteMany({ gym: club.id });
        await Assignment.deleteMany({ gym: club.id });
      }
      await Gym.deleteMany({ name, "staff.user": { $in: created } });
      await require("../models").Notice.deleteMany({
        recipient: { $in: created },
      });
      await Template.deleteMany({ user: { $in: created } });
      await GymAccount.deleteMany({ _id: { $in: created } });
      await MemberAccount.deleteMany({ _id: { $in: created } });
      await mongoose.disconnect();
    }
  });

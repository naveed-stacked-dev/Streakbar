require("dotenv").config();
const express = require("express"),
  cors = require("cors"),
  helmet = require("helmet"),
  bcrypt = require("bcryptjs");
const accounts = require("./services/accounts");
const { Gym } = require("./models");
const { wrap, fail, limit } = require("./middleware/auth");
const sessions = require("./services/sessions");
const { createUser } = require("./services/identity");
const { z, str, email, password, zone } = require("./validation");
// Match bcrypt verification cost for unknown and passwordless accounts.
const dummyHash = bcrypt.hashSync(require("node:crypto").randomBytes(32).toString("hex"), 12);
const app = express(),
  r = express.Router();
app.set(
  "trust proxy",
  process.env.TRUST_LOOPBACK_PROXY === "true" ? "loopback" : false,
);
app.use(
  helmet(),
  cors({
    credentials: true,
    origin: (
      process.env.ORIGINS ||
      "http://localhost:3000,http://localhost:3001,http://localhost:3002"
    ).split(","),
  }),
  express.json({ limit: "128kb" }),
);
r.use((req, res, next) => {
  const origin = req.get("origin");
  const portal = req.get("X-Streakbar-Portal");
  if (origin && portal) {
    const origins = {
      users: process.env.USER_PORTAL_URL || "http://localhost:3000",
      gym: process.env.GYM_PORTAL_URL || "http://localhost:3001",
      admin: process.env.ADMIN_PORTAL_URL || "http://localhost:3002",
    };
    for (const [name, url] of Object.entries(origins)) {
      if (name !== portal && new URL(url).origin === origin) fail(403, "Wrong portal.");
    }
  }
  next();
});
r.use(require("./routes/recovery"));
r.use("/session", sessions.router);
r.get("/health", (req, res) => res.json({ ok: true }));
r.post(
  "/signup",
  limit("signup", 15, 600),
  wrap(async (req, res) => {
    const b = z
      .object({ name: str, email, password, city: str, zone })
      .strict()
      .parse(req.body);
    if (req.get("X-Streakbar-Portal") === "admin") fail(403, "Administrator sign-in required.");
    if (req.get("X-Streakbar-Portal") && !["users", "gym"].includes(req.get("X-Streakbar-Portal")))
      fail(400, "Unknown session portal.");
    const u = await createUser(b, req.get("X-Streakbar-Portal") === "gym" ? "gym" : "member");
    await require("./services/accountMail").sendNotice(u.email, "welcome", accounts.portalFor(req));
    await sessions.issue(req, res.status(201), u, { created: true });
  }),
);
r.post(
  "/login",
  limit("login", 60, 600),
  wrap(async (req, res) => {
    const b = z
      .object({ email, password: z.string().min(1).max(72).refine(value => Buffer.byteLength(value) <= 72) })
      .strict()
      .parse(req.body);
    const u = await accounts.models[accounts.portalFor(req)].findOne({ email: b.email }).select("+password +credentialVersion");
    const matches = await bcrypt.compare(b.password, u?.password || dummyHash);
    if (!u?.password || !matches)
      fail(401, "Check your email and password.");
    await sessions.issue(req, res, u);
  }),
);
r.post(
  "/login/google",
  limit("member-google", 60, 600),
  wrap(async (req, res) => {
    const { idToken, zone: timezone } = z.object({
      idToken: z.string().min(1).max(16384), zone,
    }).strict().parse(req.body);
    if (accounts.portalFor(req) !== "users") fail(403, "Member portal required.");
    const google = require("./services/googleLogin");
    const claims = await google.verify(idToken);
    const { user, created } = await google.memberForGoogle(claims, timezone);
    await sessions.issue(req, res, user, { scope: "member", created });
  }),
);
r.get(
  "/discovery",
  wrap(async (req, res) => {
    const gyms = await Gym.find({ status: "approved" })
      .select(
        "name city locality address hours contact amenities photos logoUrl bannerUrl ambiencePhotos plans demo zone pin bio",
      )
      .lean();
    const term = String(req.query.q || "").toLowerCase(),
      amenity = String(req.query.amenity || "");
    res.json(
      gyms.filter(
        (g) =>
          [g.name, g.city, g.locality].some((x) =>
            x.toLowerCase().includes(term),
          ) &&
          (!amenity || g.amenities.includes(amenity)),
      ),
    );
  }),
);
r.use("/templates", require("./routes/templates"));
r.use("/notifications", require("./routes/notices"));
r.use("/admin", require("./routes/admin"));
r.use("/gyms", require("./routes/gym"));
r.use("/", require("./routes/member"));
app.use("/api/v1", r);
app.use((err, req, res, next) => {
  const code =
    err.status || (err.issues ? 400 : err.code === 11000 ? 409 : 500);
  res.status(code).json({
    error: err.issues
      ? err.issues.map((i) => i.path.join(".") + " " + i.message).join(", ")
      : code === 409 && err.code === 11000
        ? "That record already exists."
        : code >= 500
          ? "Service unavailable. Please try again."
          : err.message,
  });
});
module.exports = app;

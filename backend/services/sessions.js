const { randomBytes, createHash } = require("node:crypto");
const { Router } = require("express");
const accounts = require("./accounts");
const { RefreshSession, AdminAccount } = require("../models");
const { fail, token, wrap, versionFilter, limit } = require("../middleware/auth");

const cookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/api/v1/session",
});

function monthsFrom(now, months) {
  const end = new Date(now);
  const day = end.getUTCDate();
  end.setUTCDate(1);
  end.setUTCMonth(end.getUTCMonth() + months + 1, 0);
  end.setUTCDate(Math.min(day, end.getUTCDate()));
  return end;
}

function portalFor(req) {
  const portal = req.get("X-Streakbar-Portal");
  if (!["users", "gym", "admin"].includes(portal))
    fail(400, "Unknown session portal.");
  return portal;
}

function digest(value) {
  return createHash("sha256").update(value).digest("hex");
}

async function issue(req, res, user, scope) {
  res.set("Cache-Control", "no-store");
  // Older clients use bearer-only login.
  if (!req.get("X-Streakbar-Portal"))
    return res.json({ token: token(user, scope) });
  const portal = portalFor(req);
  if (scope === "member" && portal !== "users")
    fail(403, "Member sign-in required.");
  if (portal === "admin" && !(user instanceof AdminAccount))
    fail(403, "Platform admin access required.");
  const secret = randomBytes(32).toString("hex");
  const expires = monthsFrom(new Date(), portal === "admin" ? 1 : 3);
  const session = await RefreshSession.create({
    user: user.id,
    scope,
    credentialVersion: user.credentialVersion || 0,
    portal,
    origin: req.get("origin") || "",
    digest: digest(secret),
    expires,
  });
  res.cookie("sb_refresh_" + portal, secret, { ...cookieOptions(), expires });
  return res.json({ token: token(user, scope, session.id) });
}

const router = Router();
router.post(
  ["/refresh", "/logout"],
  limit("session", 240, 60),
  wrap(async (req, res) => {
    const portal = portalFor(req);
    const name = "sb_refresh_" + portal;
    const cookies = (req.headers.cookie || "")
      .split(";")
      .map((value) => value.trim());
    const secret = cookies
      .find((cookie) => cookie.startsWith(name + "="))
      ?.slice(name.length + 1);
    const query = {
      portal,
      origin: req.get("origin") || "",
      digest: digest(secret || ""),
    };
    res.set("Cache-Control", "no-store");
    if (req.path === "/logout") {
      await RefreshSession.deleteOne(query);
      res.clearCookie(name, cookieOptions());
      return res.sendStatus(204);
    }
    const session = await RefreshSession.findOne({
      ...query,
      expires: { $gt: new Date() },
    });
    if (!session) fail(401, "Your session has ended. Sign in again.");
    const user = await accounts.lookup({ _id: session.user }, "+credentialVersion", { credentialVersion: versionFilter(session.credentialVersion) });
    if (!user) fail(401, "Account unavailable.");
    if (portal === "admin" && !(user instanceof AdminAccount)) {
      await session.deleteOne();
      res.clearCookie(name, cookieOptions());
      fail(401, "Admin access has ended.");
    }
    res.json({ token: token(user, session.scope, session.id) });
  }),
);

module.exports = { issue, router, monthsFrom };

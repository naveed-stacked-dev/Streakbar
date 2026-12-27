const jwt = require("jsonwebtoken");
const accounts = require("../services/accounts");
const { Gym, RefreshSession } = require("../models");
const cache = require("../services/cache");
function fail(status, message) {
  throw Object.assign(Error(message), { status });
}
const wrap = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
function token(user, scope, sid) {
  const portal = Object.keys(accounts.models).find(
    (key) => user instanceof accounts.models[key],
  );
  if (!portal) fail(401, "Unknown account type.");
  return jwt.sign(
    { sub: user.id, portal, scope, sid, version: user.credentialVersion || 0 },
    process.env.JWT_SECRET,
    {
      expiresIn: sid || scope === "member" ? "1h" : "12h",
      algorithm: "HS256",
      audience: "streakbar",
    },
  );
}
const auth = wrap(async (req, res, next) => {
  let claims;
  try {
    claims = jwt.verify(
      (req.headers.authorization || "").replace(/^Bearer /, ""),
      process.env.JWT_SECRET,
      { algorithms: ["HS256"], audience: "streakbar" },
    );
  } catch {
    fail(401, "Sign in to continue.");
  }
  if (!Object.hasOwn(accounts.models, claims.portal))
    fail(401, "Please sign in again.");
  if (
    req.get("X-Streakbar-Portal") &&
    req.get("X-Streakbar-Portal") !== claims.portal
  )
    fail(403, "Wrong portal.");
  req.sessionPortal = claims.portal;
  if (claims.sid) {
    const session = await RefreshSession.findOne({
      _id: claims.sid,
      isolated: true,
      portal: claims.portal,
      user: claims.sub,
      expires: { $gt: new Date() },
    })
      .select("portal")
      .lean();
    if (!session) fail(401, "Your session has ended. Sign in again.");
    req.sessionPortal = session.portal;
  }
  const select =
    req.path === "/me" ? "+heightCm +heightUnit +weightKg +gender" : "";
  req.user = await accounts.models[claims.portal]
    .findOne({
      _id: claims.sub,
      credentialVersion: versionFilter(claims.version),
    })
    .select(select);
  if (!req.user) fail(401, "Account unavailable.");
  next();
});
function staff(...roles) {
  return wrap(async (req, res, next) => {
    const g = await Gym.findOne({
      _id: req.params.g,
      staff: { $elemMatch: { user: req.user.id, role: { $in: roles } } },
    });
    if (!g) fail(403, "This gym requires an authorized staff account.");
    req.gym = g;
    next();
  });
}
function limit(name, max, seconds) {
  return wrap(async (req, res, next) => {
    const portal = req.sessionPortal || accounts.portalFor(req);
    if (
      (await cache.increment(
        "streakbar:limit:" + portal + ":" + name + ":" + (req.user?.id || req.ip),
        seconds,
      )) > max
    )
      fail(429, "Too many attempts. Try again later.");
    next();
  });
}
function versionFilter(version) {
  return version || { $in: [null, 0] };
}
module.exports = { versionFilter, wrap, fail, token, auth, staff, limit };

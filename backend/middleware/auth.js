const jwt = require("jsonwebtoken");
const { User, Gym } = require("../models");
const cache = require("../services/cache");
function fail(status, message) {
  throw Object.assign(Error(message), { status });
}
const wrap = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
function token(user) {
  return jwt.sign({ sub: user.id }, process.env.JWT_SECRET, {
    expiresIn: "12h",
    algorithm: "HS256",
    audience: "streakbar",
  });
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
  req.user = await User.findById(claims.sub);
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
    if (
      (await cache.increment(
        "streakbar:limit:" + name + ":" + (req.user?.id || req.ip),
        seconds,
      )) > max
    )
      fail(429, "Too many attempts. Try again later.");
    next();
  });
}
module.exports = { wrap, fail, token, auth, staff, limit };

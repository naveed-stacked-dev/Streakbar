const { MemberAccount, GymAccount, AdminAccount } = require("../models");
const models = { users: MemberAccount, gym: GymAccount, admin: AdminAccount };

function portalFor(req) {
  const portal = req.get("X-Streakbar-Portal") || "users";
  if (!Object.hasOwn(models, portal))
    throw Object.assign(Error("Unknown session portal."), { status: 400 });
  return portal;
}

function create(data, kind = "member") {
  const Model = kind === "member" ? MemberAccount : models[kind];
  return Model.create(data);
}

module.exports = { models, portalFor, create };

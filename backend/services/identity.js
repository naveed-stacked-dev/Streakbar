const bcrypt = require("bcryptjs");
const { randomBytes } = require("node:crypto");
const { User } = require("../models");
async function createUser({ password, ...data }) {
  return User.create({
    ...data,
    email: data.email.toLowerCase(),
    memberId: "SB-" + randomBytes(6).toString("hex").toUpperCase(),
    password: await bcrypt.hash(password, 12),
  });
}
module.exports = { createUser };

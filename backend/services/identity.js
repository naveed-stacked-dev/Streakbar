const bcrypt = require("bcryptjs");
const { randomInt } = require("node:crypto");
const { User } = require("../models");

const userIdPattern = /^\p{L}{3}-\d{6}$/u;
async function withUserId(name, save) {
  const letters = name.normalize("NFKD").toUpperCase().match(/\p{L}/gu) || [];
  const prefix = [...letters, "X", "X", "X"].slice(0, 3).join("");
  for (let attempt = 0; ; attempt++) {
    const id = prefix + "-" + String(randomInt(1000000)).padStart(6, "0");
    try {
      return await save(id);
    } catch (error) {
      if (error.code !== 11000 || !error.keyPattern?.memberId || attempt >= 20)
        throw error;
    }
  }
}
async function createUser({ password, ...data }) {
  const hash = await bcrypt.hash(password, 12);
  return withUserId(data.name, (memberId) =>
    User.create({
      ...data,
      email: data.email.toLowerCase(),
      memberId,
      password: hash,
    }),
  );
}
module.exports = { createUser, userIdPattern, withUserId };

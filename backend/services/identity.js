const bcrypt = require("bcryptjs");
const { randomInt } = require("node:crypto");
const accounts = require("./accounts");

const userIdPattern = /^\p{L}{3}-\d{6}$/u;
async function withNameCode(name, field, save, excluded) {
  const letters = name.normalize("NFKD").toUpperCase().match(/\p{L}/gu) || [];
  const prefix = [...letters, "X", "X", "X"].slice(0, 3).join("");
  for (let attempt = 0; ; attempt++) {
    const id = prefix + "-" + String(randomInt(1000000)).padStart(6, "0");
    if (id === excluded) continue;
    try {
      return await save(id);
    } catch (error) {
      if (error.code !== 11000 || !error.keyPattern?.[field] || attempt >= 20)
        throw error;
    }
  }
}
function withUserId(name, save) {
  return withNameCode(name, "memberId", save);
}
function withAttendanceCode(user, save) {
  return withNameCode(user.name, "token", save, user.memberId);
}
async function createUser({ password, ...data }, kind = "member") {
  const hash = await bcrypt.hash(password, 12);
  return withUserId(data.name, (memberId) =>
    accounts.create({
      ...data,
      email: data.email.toLowerCase(),
      memberId,
      password: hash,
    }, kind),
  );
}
module.exports = { createUser, userIdPattern, withUserId, withAttendanceCode };

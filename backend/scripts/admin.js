require("dotenv").config();
const mongoose = require("mongoose"),
  { AdminAccount } = require("../models"),
  { createUser } = require("../services/identity"),
  v = require("../validation");
async function run() {
  const email = v.email.parse(process.env.ADMIN_EMAIL),
    password = v.password.parse(process.env.ADMIN_PASSWORD);
  await mongoose.connect(
    process.env.MONGO_URI || "mongodb://127.0.0.1:27017/streakbar",
  );
  await require("../services/accountMigration").migrateAccounts();
  if (await AdminAccount.exists({}))
    throw Error("An administrator already exists.");
  await createUser({
    _id: "streakbar-bootstrap-admin",
    email,
    password,
    name: "Platform admin",
    city: "Hyderabad",
    zone: "Asia/Kolkata",
  }, "admin");
  console.log("Administrator created.");
}
run()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());

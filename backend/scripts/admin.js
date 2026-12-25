require("dotenv").config();
const mongoose = require("mongoose"),
  { User } = require("../models"),
  { createUser } = require("../services/identity"),
  v = require("../validation");
async function run() {
  const email = v.email.parse(process.env.ADMIN_EMAIL),
    password = v.password.parse(process.env.ADMIN_PASSWORD);
  await mongoose.connect(
    process.env.MONGO_URI || "mongodb://127.0.0.1:27017/streakbar",
  );
  if (await User.exists({ admin: true }))
    throw Error("An administrator already exists.");
  await createUser({
    _id: "streakbar-bootstrap-admin",
    email,
    password,
    name: "Platform admin",
    city: "Hyderabad",
    zone: "Asia/Kolkata",
    admin: true,
  });
  console.log("Administrator created.");
}
run()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());

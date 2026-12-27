require("dotenv").config();
const mongoose = require("mongoose");
const app = require("./app");
async function start() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)
    throw Error(
      "Set JWT_SECRET to a random secret of at least 32 characters in backend/.env",
    );
  await mongoose.connect(
    process.env.MONGO_URI || "mongodb://127.0.0.1:27017/streakbar",
  );
  await Promise.all(Object.values(require("./models")).map((m) => m.init()));
  await require("./services/accountMigration").migrateAccounts();
  const { scheduleExpiries } = require("./services/notices");
  async function refreshExpiries() {
    try {
      await scheduleExpiries();
    } catch (e) {
      console.error("Unable to create expiry reminders:", e.message);
    }
    setTimeout(refreshExpiries, 60 * 60 * 1000).unref();
  }
  void refreshExpiries();
  app.listen(Number(process.env.PORT) || 5000, () =>
    console.log("Streakbar API ready"),
  );
}
start().catch((e) => {
  console.error(e.message);
  process.exit(1);
});

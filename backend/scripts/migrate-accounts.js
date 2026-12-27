require("dotenv").config();
const mongoose = require("mongoose");
const { migrateAccounts } = require("../services/accountMigration");

async function run() {
  await mongoose.connect(
    process.env.MONGO_URI || "mongodb://127.0.0.1:27017/streakbar",
    { autoCreate: false, autoIndex: false },
  );
  console.log("Migrated accounts", await migrateAccounts());
}
run()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());

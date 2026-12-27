require("dotenv").config();
const mongoose = require("mongoose");

async function migrate() {
  await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/streakbar");
  const db = mongoose.connection.db;
  const weeks = db.collection("weeks");
  const count = await weeks.countDocuments();
  if (count) {
    await weeks.rename("workouts", { dropTarget: false });
    if (await db.collection("workouts").countDocuments() !== count)
      throw Error("Workout count changed during migration.");
    console.log("Migrated weekly workouts:", count);
  }
  const notices = await db.collection("notices").updateMany(
    { scope: "user", destination: "Plans" },
    { $set: { destination: "Workouts" } },
  );
  console.log("Updated member notifications:", notices.modifiedCount);
}

migrate().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());

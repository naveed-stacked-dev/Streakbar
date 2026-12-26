require("dotenv").config();
const mongoose = require("mongoose"),
  { Link, Gym } = require("../models"),
  { ensureMemberId } = require("../controllers/membership");
async function run() {
  await mongoose.connect(
    process.env.MONGO_URI || "mongodb://127.0.0.1:27017/streakbar",
  );
  await Link.init();
  let count = 0;
  for await (const link of Link.find({
    gymMemberId: null,
    "periods.state": "accepted",
  }).cursor()) {
    const gym = await Gym.findById(link.gym);
    if (!gym) throw Error("Gym missing for link " + link.id);
    await ensureMemberId(link, gym);
    count++;
  }
  console.log("Assigned gym member IDs to " + count + " linked accounts.");
}
run()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());

require("dotenv").config();
const mongoose = require("mongoose"),
  { Gym, Link, Visit, Workout, Note, Diet } = require("../models"),
  { createUser } = require("../services/identity"),
  { localDate, offset } = require("../services/time");
const { randomUUID } = require("node:crypto");
const zone = "Asia/Kolkata",
  day = localDate(new Date(), zone);
async function run() {
  if (process.env.NODE_ENV === "production")
    throw Error("Demo seed is for development only.");
  await mongoose.connect(
    process.env.MONGO_URI || "mongodb://127.0.0.1:27017/streakbar",
  );
  await Promise.all(Object.values(require("../models")).map((m) => m.init()));
  await require("../services/accountMigration").migrateAccounts();
  const accounts = {};
  for (const [role, name] of Object.entries({
    owner: "Isha Rao",
    reception: "Ravi Das",
    trainer: "Neha Shah",
    member: "Arjun Mehta",
    independent: "Maya Patel",
    secondowner: "Dev Kumar",
  })) {
    const email = role + "@streakbar.test";
    accounts[role] =
      (await require("../services/accounts").lookup({ email })) ||
      (await createUser({
        name,
        email,
        password: "StreakbarDemo1!",
        city: "Hyderabad",
        zone,
        demo: true,
      }, ["member", "independent"].includes(role) ? "member" : "gym"));
  }
  for (const [index, name] of ["Iron District", "Forma Athletics"].entries()) {
    const id = "demo-gym-" + index,
      locality = index ? "Banjara Hills" : "Jubilee Hills";
    await Gym.updateOne(
      { _id: id },
      {
        $setOnInsert: {
          name,
          locality,
          city: "Hyderabad",
          zone,
          demo: true,
          status: "approved",
          address: (index ? "Road 12, " : "Road 36, ") + locality,
          hours: "Mon–Sat 05:30–22:00 · Sun 07:00–18:00",
          contact: index ? "forma@example.test" : "iron@example.test",
          amenities: index
            ? ["Functional training", "Showers", "Cardio"]
            : ["Strength", "Cardio", "Showers"],
          photos: [index ? "/photos/club.jpg" : "/photos/training-floor.jpg"],
          plans: ["Monthly access", "Quarterly access"],
          staff: index
            ? [{ user: accounts.secondowner.id, role: "owner" }]
            : ["owner", "reception", "trainer"].map((r) => ({
                user: accounts[r].id,
                role: r === "reception" ? "receptionist" : r,
              })),
        },
      },
      { upsert: true },
    );
    await Gym.updateOne(
      { _id: id, demo: true, "pin.latitude": { $exists: false } },
      {
        $set: {
          pin: index
            ? { latitude: 17.4157, longitude: 78.4347 }
            : { latitude: 17.4311, longitude: 78.4094 },
        },
      },
    );
  }
  const user = accounts.member.id,
    gym = "demo-gym-0";
  await Link.updateOne(
    { user, gym },
    {
      $setOnInsert: {
        user,
        gym,
        trainer: accounts.trainer.id,
        periods: [
          {
            id: randomUUID(),
            plan: "Monthly access",
            start: offset(day, -20),
            end: offset(day, 10),
            state: "accepted",
          },
        ],
      },
    },
    { upsert: true },
  );
  const link = await Link.findOne({ user, gym });
  if (!link.gymMemberId) await require("../controllers/membership").ensureMemberId(link, await Gym.findById(gym));
  for (const n of [-18, -17, -16, -15, -14, -13, -10, -8, -7, -4, -3, -2, -1]) {
    const date = offset(day, n);
    await Visit.updateOne(
      { user, place: gym, date },
      {
        $setOnInsert: {
          user,
          place: gym,
          date,
          at: new Date(date + "T04:05:00Z"),
          name: "Iron District",
          zone,
          kind: "gym",
          membership: link.id,
          actor: user,
        },
      },
      { upsert: true },
    );
  }
  for (const n of [-12, -5])
    await Note.updateOne(
      { user, date: offset(day, n) },
      { $setOnInsert: { state: "rest" } },
      { upsert: true },
    );
  for (let d = 0; d < 7; d++)
    await Workout.updateOne(
      { user, day: d },
      {
        $setOnInsert: {
          items: [
            { name: "Barbell squat", sets: 4, reps: 8 },
            { name: "Dumbbell bench press", sets: 3, reps: 12 },
            { name: "Lat pulldown", sets: 3, reps: 10 },
            { name: "Incline walk", minutes: 15 },
          ].map((x) => ({ ...x, id: randomUUID() })),
        },
      },
      { upsert: true },
    );
  if (!(await Diet.exists({ user, gym })))
    await Diet.create({
      user,
      gym,
      author: accounts.trainer.id,
      effective: day,
      published: true,
      meals: [
        { name: "Breakfast", portion: "Yogurt, oats and fruit" },
        { name: "Lunch", portion: "Rice, dal and seasonal vegetables" },
      ],
      notes: "Prepared by your demo trainer.",
    });
  console.log(
    "Demo gyms and accounts ready. Global user ID " + accounts.member.memberId,
  );
}
run()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());

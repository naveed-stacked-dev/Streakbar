const mongoose = require("mongoose");
const { randomUUID } = require("node:crypto");
const { Schema } = mongoose;
function model(name, fields, indices = []) {
  const schema = new Schema(
    { _id: { type: String, default: () => randomUUID() }, ...fields },
    { timestamps: true, versionKey: false },
  );
  for (const [keys, options] of indices) schema.index(keys, options);
  return mongoose.model(name, schema);
}
const exercise = new Schema(
  {
    id: String,
    name: String,
    sets: Number,
    reps: Number,
    minutes: Number,
    done: Boolean,
  },
  { _id: false },
);
const audit = new Schema(
  { action: String, actor: String, at: Date },
  { _id: false },
);
const period = new Schema(
  {
    id: String,
    plan: String,
    start: String,
    end: String,
    details: String,
    state: String,
  },
  { _id: false },
);
const User = model("User", {
  name: String,
  email: { type: String, unique: true },
  password: { type: String, select: false },
  city: String,
  zone: String,
  memberId: { type: String, unique: true },
  admin: Boolean,
  demo: Boolean,
});
const Gym = model("Gym", {
  name: String,
  city: String,
  locality: String,
  address: String,
  hours: String,
  contact: String,
  amenities: [String],
  photos: [String],
  zone: String,
  status: String,
  demo: Boolean,
  plans: [String],
  invites: [{ _id: false, user: String, role: String }],
  staff: [{ _id: false, user: String, role: String }],
  audit: [audit],
});
const Link = model(
  "Link",
  {
    gym: String,
    user: String,
    trainer: String,
    periods: [period],
    audit: [audit],
  },
  [[{ gym: 1, user: 1 }, { unique: true }]],
);
const Visit = model(
  "Visit",
  {
    user: String,
    place: String,
    kind: String,
    name: String,
    date: String,
    zone: String,
    at: Date,
    actor: String,
    reason: String,
    audit: [audit],
  },
  [[{ user: 1, place: 1, date: 1 }, { unique: true }]],
);
const Location = model("Location", {
  user: String,
  name: String,
  zone: String,
  token: { type: String, unique: true },
  revoked: Boolean,
});
const Note = model("Note", { user: String, date: String, state: String }, [
  [{ user: 1, date: 1 }, { unique: true }],
]);
const Week = model("Week", { user: String, day: Number, items: [exercise] }, [
  [{ user: 1, day: 1 }, { unique: true }],
]);
const Day = model("Day", { user: String, date: String, items: [exercise] }, [
  [{ user: 1, date: 1 }, { unique: true }],
]);
const Diet = model("Diet", {
  gym: String,
  user: String,
  author: String,
  effective: String,
  meals: [{ _id: false, name: String, portion: String }],
  notes: String,
  published: Boolean,
});
module.exports = { User, Gym, Link, Visit, Location, Note, Week, Day, Diet };

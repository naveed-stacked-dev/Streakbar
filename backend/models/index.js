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
    origin: String,
    entryKey: String,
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
    planId: String,
    price: Number,
    currency: String,
    duration: Number,
    unit: String,
    fullName: String,
    address: String,
    phone: String,
    state: String,
  },
  { _id: false },
);
const accountFields = {
  heightCm: { type: Number, select: false },
  heightUnit: { type: String, enum: ["cm", "ft"], select: false },
  weightKg: { type: Number, select: false },
  gender: { type: String, select: false },
  phone: String,
  name: String,
  email: { type: String, unique: true },
  password: { type: String, select: false },
  credentialVersion: { type: Number, select: false },
  resetDigest: { type: String, sparse: true, unique: true, select: false },
  resetExpires: { type: Date, select: false },
  resetPortal: { type: String, select: false },
  city: String,
  zone: String,
  memberId: { type: String, unique: true, immutable: true },
  audit: [audit],
  demo: Boolean,
};
const MemberAccount = model("MemberAccount", accountFields);
const GymAccount = model("GymAccount", accountFields);
const AdminAccount = model("AdminAccount", { ...accountFields, admin: { type: Boolean, default: true, immutable: true } });
// Global keys keep signup, Google linking and member codes unique across account types.
const AccountKey = model("AccountKey", {
  kind: { type: String, enum: ["member", "gym", "admin"], required: true },
  email: { type: String, unique: true, required: true },
  memberId: { type: String, unique: true, sparse: true },
  googleUid: { type: String, unique: true, sparse: true, select: false },
  pending: { type: Schema.Types.Mixed, select: false },
});
const LocationPermission = model(
  "LocationPermission",
  { user: String, browserId: String, choice: String },
  [[{ user: 1, browserId: 1 }, { unique: true }]],
);
const Gym = model("Gym", {
  bio: String,
  pin: { latitude: Number, longitude: Number },
  name: String,
  city: String,
  locality: String,
  address: String,
  hours: String,
  contact: String,
  amenities: [String],
  photos: [String],
  logoUrl: String,
  bannerUrl: String,
  ambiencePhotos: [String],
  zone: String,
  status: String,
  demo: Boolean,
  plans: [String],
  roles: [{ _id: false, id: String, name: String, permissions: [String] }],
  offers: [
    {
      _id: false,
      id: String,
      name: String,
      price: Number,
      currency: String,
      duration: Number,
      unit: String,
      archived: Boolean,
      inclusions: [String],
      description: String,
    },
  ],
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
    gymMemberId: String,
    manual: Boolean,
    periods: [period],
    audit: [audit],
  },
  [
    [{ gym: 1, user: 1 }, { unique: true }],
    [
      { user: 1, gymMemberId: 1 },
      {
        unique: true,
        partialFilterExpression: { gymMemberId: { $type: "string" } },
      },
    ],
    [
      { gym: 1, gymMemberId: 1 },
      {
        unique: true,
        partialFilterExpression: { gymMemberId: { $type: "string" } },
      },
    ],
  ],
);
const Visit = model(
  "Visit",
  {
    user: String,
    place: String,
    membership: { type: String, ref: "Link" },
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
  pin: { latitude: Number, longitude: Number },
  user: String,
  name: String,
  zone: String,
  token: { type: String, unique: true },
  legacyToken: { type: String, select: false },
  revoked: Boolean,
});
const Note = model("Note", { user: String, date: String, state: String }, [
  [{ user: 1, date: 1 }, { unique: true }],
]);
const Workout = model("Workout", { user: String, day: Number, items: [exercise] }, [
  [{ user: 1, day: 1 }, { unique: true }],
]);
const Day = model(
  "Day",
  {
    user: String,
    date: String,
    items: [exercise],
    source: String,
    banks: Schema.Types.Mixed,
  },
  [[{ user: 1, date: 1 }, { unique: true }]],
);
const Diet = model("Diet", {
  gym: String,
  user: String,
  author: String,
  effective: String,
  meals: [{ _id: false, name: String, portion: String }],
  notes: String,
  published: Boolean,
});
const Notice = model(
  "Notice",
  {
    recipient: String,
    gym: String,
    scope: String,
    eventKey: String,
    title: String,
    message: String,
    destination: String,
    type: String,
    read: Date,
    expires: Date,
  },
  [
    [{ recipient: 1, eventKey: 1, scope: 1 }, { unique: true }],
    [{ expires: 1 }, { expireAfterSeconds: 0 }],
  ],
);
const GymPhotoUpload = model(
  "GymPhotoUpload",
  {
    gym: String,
    owner: String,
    slot: String,
    key: String,
    mimeType: String,
    sizeBytes: Number,
    previousUrl: String,
    completedUrl: String,
    expires: Date,
  },
  [[{ expires: 1 }, { expireAfterSeconds: 0 }]],
);
const Template = model("Template", {
  user: String,
  gym: String,
  content: Schema.Types.Mixed,
});
const Assignment = model(
  "Assignment",
  {
    gym: String,
    user: String,
    template: String,
    effective: String,
    version: Date,
    publishedAt: Date,
    revokedAt: Date,
    content: Schema.Types.Mixed,
  },
  [
    [
      { gym: 1, user: 1, template: 1, effective: 1, version: 1 },
      { unique: true, partialFilterExpression: { version: { $type: "date" } } },
    ],
  ],
);
const RefreshSession = model("RefreshSession", {
  user: String, scope: String, portal: String, origin: String, credentialVersion: Number,
  digest: { type: String, unique: true }, expires: Date,
}, [[{ expires: 1 }, { expireAfterSeconds: 0 }]]);
module.exports = {
  RefreshSession,
  LocationPermission,
  GymPhotoUpload,
  Template,
  Assignment,
  Notice,
  MemberAccount, GymAccount, AdminAccount, AccountKey,
  Gym,
  Link,
  Visit,
  Location,
  Note,
  Workout,
  Day,
  Diet,
};

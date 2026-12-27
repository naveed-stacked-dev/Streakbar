const router = require("express").Router();
const crypto = require("node:crypto");
const {
  Gym,
  Visit,
  Note,
  Workout,
  Day,
  Diet,
  Location,
  LocationPermission,
} = require("../models");
const { wrap, auth, fail, limit } = require("../middleware/auth");
const { z, str, date, zone, item } = require("../validation");
const { decide, records, checkin } = require("../controllers/membership");
const { localDate, streak } = require("../services/time");
const { activeToday, schedule } = require("../services/workout");
const cache = require("../services/cache");
const { withAttendanceCode, userIdPattern } = require("../services/identity");

async function personalLocations(user) {
  const scope = { user: user.id, revoked: false };
  const locations = await Location.find(scope);
  // Upgrade old passes once while keeping their printed QR codes scannable.
  const passes = await Promise.all(locations.map(async (place) => {
    if (userIdPattern.test(place.token)) return place;
    const key = { ...scope, _id: place.id };
    const updated = await withAttendanceCode(user, (token) =>
      Location.findOneAndUpdate(
        { ...key, token: place.token },
        { $set: { token, legacyToken: place.token } },
        { new: true },
      ),
    );
    return updated || Location.findOne(key);
  }));
  return passes.filter(Boolean);
}

router.use(auth, (req, res, next) => {
  const profile = (req.method === "GET" && req.path === "/me") ||
    (req.method === "PUT" && req.path === "/account");
  if (!profile && req.sessionPortal !== "users") fail(403, "Member portal required.");
  next();
});
router.get(
  "/me",
  wrap(async (req, res) => {
    const u = req.user,
      user = u.id,
      day = localDate(new Date(), u.zone);
    if (req.sessionPortal !== "users") {
      const staff = req.sessionPortal === "gym"
        ? await Gym.find({ $or: [{ "staff.user": user }, { "invites.user": user }] }).select("name staff invites zone city").lean()
        : [];
      return res.json({
        user: { ...u.toObject(), userId: u.memberId },
        // Lean reads skip array defaults on older gym profiles.
        gyms: staff.flatMap(g => (g.staff ?? []).filter(s => s.user === user).map(s =>
          ({ id: g._id, name: g.name, city: g.city, role: s.role }))),
        invites: staff.flatMap(g => (g.invites ?? []).filter(i => i.user === user).map(i =>
          ({ id: g._id, name: g.name, role: i.role }))),
      });
    }
    const [
      links,
      visits,
      notes,
      week,
      session,
      history,
      diets,
      locations,
    ] = await Promise.all([
      records({ user }),
      Visit.find({ user }).sort({ at: -1 }),
      Note.find({ user }),
      Workout.find({ user }),
      activeToday(user, day),
      Day.find({ user, date: { $lt: day } }).sort({ date: -1 }),
      Diet.find({ user, published: true }).sort({
        effective: -1,
        createdAt: -1,
      }),
      personalLocations(u),
    ]);
    res.json({
      user: { ...u.toObject(), userId: u.memberId },
      invites: [],
      gyms: [],
      links: links.map(({ audit, ...rest }) => rest),
      visits,
      notes,
      workouts: week,
      week,
      session: {
        date: session.date,
        items: session.items,
        source: session.source,
        sourceLabel:
          session.source && session.source !== "personal"
            ? await require("../services/assignments")
                .eligible(user)
                .then((list) => {
                  const a = list.find((x) => x._id === session.source);
                  return a && a.gymName + " · " + a.content.name;
                })
            : "Personal plan",
      },
      history: history.map((d) => ({
        date: d.date,
        items: [
          ...d.items,
          ...Object.entries(d.banks || {})
            .filter(([source]) => source !== (d.source || "personal"))
            .flatMap(([, items]) => items.filter((i) => i.done)),
        ],
      })),
      diets: diets.filter((d) =>
        links.some(
          (l) =>
            l.gym === d.gym && l.periods.some((p) => p.status === "active"),
        ),
      ),
      locations,
      day,
      streak: streak(visits, u.zone),
    });
  }),
);
router.get(
  "/gym-profile/:id",
  wrap(async (req, res) => {
    const id = req.params.id,
      linked = await require("../models").Link.exists({
        user: req.user.id,
        gym: id,
      });
    const gym = await Gym.findOne(
      linked ? { _id: id } : { _id: id, status: "approved" },
    ).select(
      "name city locality address hours contact amenities photos logoUrl bannerUrl ambiencePhotos plans demo zone pin bio",
    );
    if (!gym) fail(404, "Gym profile unavailable.");
    res.json(gym);
  }),
);
router.put(
  "/account/location-permission",
  limit("location-permission", 20, 60),
  wrap(async (req, res) => {
    const { browserId, choice } = z
      .object({
        browserId: z.string().uuid(),
        choice: z.enum(["granted", "denied"]),
      })
      .parse(req.body);
    await LocationPermission.updateOne(
      { user: req.user.id, browserId },
      { $set: { choice } },
      { upsert: true },
    );
    res.json({ ok: true });
  }),
);
const measurement = (max) =>
  z.union([z.literal("").transform(() => null), z.number(), z.string().regex(/^\d+(\.\d+)?$/).transform(Number)])
    .pipe(z.number().positive().max(max).nullable()).optional();

router.put(
  "/account",
  wrap(async (req, res) => {
    const b = z
      .object({
        name: str,
        phone: z.string().max(32).optional(),
        heightCm: measurement(300),
        heightUnit: z.enum(["cm", "ft"]).optional(),
        weightKg: measurement(1000),
        gender: z.enum(["", "Male", "Female", "Non-binary", "Other"]).optional(),
        city: str,
        zone,
      })
      .parse(req.body);
    await req.user.updateOne({ $set: b });
    res.json({ ok: true });
  }),
);
router.post(
  "/requests/:id",
  wrap(async (req, res) => {
    await decide(
      req.user.id,
      req.params.id,
      z.enum(["accepted", "declined"]).parse(req.body.state),
    );
    res.json({ ok: true });
  }),
);
router.post(
  "/locations",
  wrap(async (req, res) => {
    const b = z
      .object({
        name: str,
        zone,
        pin: require("../validation").profile.shape.pin.unwrap(),
      })
      .parse(req.body);
    res.json(
      await withAttendanceCode(req.user, (token) =>
        Location.create({ ...b, user: req.user.id, token, revoked: false }),
      ),
    );
  }),
);
router.delete(
  "/locations/:id",
  wrap(async (req, res) => {
    await Location.updateOne(
      { _id: req.params.id, user: req.user.id },
      { $set: { revoked: true } },
    );
    res.json({ ok: true });
  }),
);
router.post(
  "/scan",
  limit("scan", 40, 60),
  wrap(async (req, res) => {
    const { code } = z.object({ code: str }).parse(req.body);
    let place, kind;
    if (code.startsWith("gym-") && !userIdPattern.test(code)) {
      const id = await cache.get("streakbar:scan:" + code);
      if (id) place = await Gym.findById(id);
      kind = "gym";
    } else {
      place = await Location.findOne({
        $or: [
          { token: userIdPattern.test(code) ? code.toUpperCase() : code },
          { legacyToken: code },
        ],
        user: req.user.id,
        revoked: false,
      });
      kind = "personal";
    }
    if (!place)
      fail(
        410,
        "Code expired or unavailable. Scan the current QR at your location.",
      );
    if (!Number.isFinite(place.pin?.latitude))
      fail(409, "A confirmed location is required. Create a new pinned QR.");

    require("../services/geofence").verifyPosition(place.pin, req.body.fix);
    res.json(await checkin(req.user.id, place, kind, req.user.id, ""));
  }),
);
router.put(
  "/calendar",
  wrap(async (req, res) => {
    const b = z
      .object({ date, state: z.enum(["rest", "leave", "blank"]) })
      .parse(req.body);
    await Note.updateOne(
      { date: b.date, user: req.user.id },
      { $set: { state: b.state } },
      { upsert: true },
    );
    res.json({ ok: true });
  }),
);
router.put(
  ["/workouts/:day", "/week/:day"],
  wrap(async (req, res) => {
    const day = z.coerce.number().int().min(0).max(6).parse(req.params.day);
    const items = z
      .array(item)
      .max(80)
      .parse(req.body.items)
      .map((i) => ({ ...i, id: i.id || crypto.randomUUID() }));
    await Workout.updateOne(
      { user: req.user.id, day },
      { $set: { items } },
      { upsert: true },
    );
    res.json({ ok: true });
  }),
);
router.post(
  "/today",
  wrap(async (req, res) => {
    const b = item.parse(req.body),
      day = localDate(new Date(), req.user.zone);
    const session = await activeToday(req.user.id, day);
    let entry = {
      ...b,
      id: crypto.randomUUID(),
      done: false,
      origin: "custom",
    };
    if (
      req.body.plannerDay !== undefined ||
      req.body.assignment !== undefined
    ) {
      const weekday = z.number().int().min(0).max(6).parse(req.body.plannerDay);
      const source =
        req.body.assignment === undefined
          ? "personal"
          : str.parse(req.body.assignment);
      const rows = await schedule(req.user.id, weekday, source);
      if (!rows) fail(403, "An active assignment is required.");
      const row =
        source === "personal"
          ? rows.find((i) => i.id === b.id)
          : b.id ? rows.find((i) => i.id === b.id)
          : rows[z.number().int().nonnegative().parse(req.body.index)];
      if (!row) fail(404, "Workout changed. Refresh Workouts.");
      entry = { ...row, id: crypto.randomUUID(), origin: "plan", done: false };
    }
    const query = { _id: session.id, source: session.source || null };
    if (entry.entryKey) query["items.entryKey"] = { $ne: entry.entryKey };
    await Day.updateOne(query, { $push: { items: entry } });
    const saved = await Day.findById(session.id);
    if (
      !saved?.items.some(
        (i) =>
          i.id === entry.id ||
          (entry.entryKey && i.entryKey === entry.entryKey),
      )
    )
      fail(409, "Session changed. Refresh and retry.");
    res.json(saved);
  }),
);
router.put(
  "/today/:id",
  wrap(async (req, res) => {
    const done = z.boolean().parse(req.body.done);
    const date = localDate(new Date(), req.user.zone);
    const session = await activeToday(req.user.id, date);
    const s = await Day.findOneAndUpdate(
      {
        user: req.user.id,
        date,
        source: session.source || null,
        "items.id": req.params.id,
      },
      { $set: { "items.$.done": done } },
      { new: true },
    );
    if (!s) fail(404, "Exercise unavailable. Refresh Today.");
    res.json(s);
  }),
);
router.delete(
  "/today/:id",
  wrap(async (req, res) => {
    const date = localDate(new Date(), req.user.zone);
    const current = await activeToday(req.user.id, date);
    const session = await Day.findOneAndUpdate(
      { user: req.user.id, date, source: current.source || null },
      { $pull: { items: { id: req.params.id } } },
      { new: true },
    );
    if (!session) fail(404, "Daily session unavailable.");
    res.json(session);
  }),
);
module.exports = router;

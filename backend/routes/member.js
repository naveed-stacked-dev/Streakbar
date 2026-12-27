const router = require("express").Router();
const crypto = require("node:crypto");
const {
  User,
  Gym,
  Visit,
  Note,
  Week,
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
router.use(auth);
router.get(
  "/me",
  wrap(async (req, res) => {
    const u = req.user,
      user = u.id,
      day = localDate(new Date(), u.zone);
    const [
      gyms,
      links,
      visits,
      notes,
      week,
      session,
      history,
      diets,
      locations,
    ] = await Promise.all([
      Gym.find({ "staff.user": user }).select("name staff zone").lean(),
      records({ user }),
      Visit.find({ user }).sort({ at: -1 }),
      Note.find({ user }),
      Week.find({ user }),
      activeToday(user, day),
      Day.find({ user, date: { $lt: day } }).sort({ date: -1 }),
      Diet.find({ user, published: true }).sort({
        effective: -1,
        createdAt: -1,
      }),
      Location.find({ user, revoked: false }),
    ]);
    const invites = await Gym.find({ "invites.user": user })
      .select("name invites")
      .lean();
    res.json({
      user: { ...u.toObject(), userId: u.memberId },
      invites: invites.map((g) => ({
        id: g._id,
        name: g.name,
        role: g.invites.find((i) => i.user === user).role,
      })),
      gyms: gyms.map((g) => ({
        id: g._id,
        name: g.name,
        role: g.staff.find((s) => s.user === user).role,
      })),
      links: links.map(({ audit, ...rest }) => rest),
      visits,
      notes,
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
        weightKg: measurement(1000),
        gender: z.enum(["", "Male", "Female", "Non-binary", "Other"]).optional(),
        city: str,
        zone,
      })
      .parse(req.body);
    await User.updateOne({ _id: req.user.id }, { $set: b });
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
      await Location.create({
        ...b,
        user: req.user.id,
        token: "P-" + crypto.randomBytes(5).toString("hex").toUpperCase(),
        revoked: false,
      }),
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
    if (code.startsWith("gym-")) {
      const id = await cache.get("streakbar:scan:" + code);
      if (id) place = await Gym.findById(id);
      kind = "gym";
    } else {
      place = await Location.findOne({
        token: code,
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
  "/week/:day",
  wrap(async (req, res) => {
    const day = z.coerce.number().int().min(0).max(6).parse(req.params.day);
    const items = z
      .array(item)
      .max(80)
      .parse(req.body.items)
      .map((i) => ({ ...i, id: i.id || crypto.randomUUID() }));
    await Week.updateOne(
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
          : rows[z.number().int().nonnegative().parse(req.body.index)];
      if (!row) fail(404, "Plan row changed. Refresh Plans.");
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

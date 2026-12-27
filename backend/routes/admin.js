const router = require("express").Router();
const { GymAccount, MemberAccount } = require("../models");
const { AdminAccount, Gym, Link, Visit } = require("../models");
const { auth, wrap, fail } = require("../middleware/auth");
const { z } = require("../validation");
const { event, records } = require("../controllers/membership");
router.use(auth, (req, res, next) => {
  if (!(req.user instanceof AdminAccount))
    return res.status(403).json({ error: "Platform admin access required." });
  next();
});
router.post("/accounts", require("../middleware/auth").limit("admin-create", 10, 600),
  wrap(async (req, res) => {
    const { str, email, password, zone } = require("../validation");
    const input = z.object({ name: str, city: str, email, password, zone }).strict().parse(req.body);
    const account = await require("../services/identity").createUser(input, "admin");
    await require("../services/accountMail").sendNotice(account.email, "welcome", "admin");
    res.status(201).json({ id: account.id });
  }),
);
router.post(
  "/gyms",
  wrap(async (req, res) => {
    const { profile, email } = require("../validation");
    const input = profile
      .extend({ ownerEmail: email, requestId: z.string().uuid() })
      .parse(req.body);
    const { ownerEmail, requestId, ...fields } = input;
    const owner = await GymAccount.findOne({ email: ownerEmail });
    if (!owner) fail(404, "Ask the owner to register their account first.");
    const id = "GYM-" + requestId.toUpperCase();
    const gym = await Gym.findOneAndUpdate(
      { _id: id },
      {
        $setOnInsert: {
          ...fields,
          status: "approved",
          staff: [{ user: owner.id, role: "owner" }],
          audit: [event(req.user.id, "Gym created and owner linked")],
        },
      },
      { upsert: true, new: true },
    );
    res.json(gym);
  }),
);
router.get(
  "/",
  wrap(async (req, res) => {
    const [users, gyms, links, visits] = await Promise.all([
      MemberAccount.find({}, "name email memberId city"),
      Gym.find().select("name city status demo staff"),
      records({}),
      Visit.countDocuments({ kind: "gym" }),
    ]);
    res.json({
      users,
      gyms,
      active: links
        .flatMap((x) => x.periods)
        .filter((x) => x.status === "active").length,
      visits,
    });
  }),
);
router.get(
  "/pending-gyms",
  wrap(async (_req, res) => {
    res.json(await Gym.find({ status: "pending" })
      .select("name city locality createdAt")
      .sort({ createdAt: -1 }).lean());
  }),
);
router.get(
  "/gyms/:id",
  wrap(async (req, res) => {
    const gym = await Gym.findById(req.params.id);
    if (!gym) fail(404, "Gym unavailable.");
    res.json({
      gym,
      owners: await GymAccount.find({
        _id: {
          $in: gym.staff.filter((s) => s.role === "owner").map((s) => s.user),
        },
      }, "name email"),
      links: await records({ gym: gym.id }),
      visits: await Visit.find({ kind: "gym", place: gym.id }).sort({ at: -1 }),
    });
  }),
);
router.get(
  "/users/:id",
  wrap(async (req, res) => {
    const user = await MemberAccount.findOne({ _id: req.params.id });
    if (!user) fail(404, "Account unavailable.");
    res.json({
      user,
      visits: await Visit.find({ user: user.id, kind: "gym" }),
      links: await records({ user: user.id }),
      staff: await Gym.find({ "staff.user": user.id }).select("name staff"),
    });
  }),
);
router.put(
  "/gyms/:id",
  wrap(async (req, res) => {
    const status = z.enum(["approved", "suspended"]).parse(req.body.status);
    const row = await Gym.findByIdAndUpdate(req.params.id, {
      $set: { status },
      $push: { audit: event(req.user.id, "Listing " + status) },
    });
    if (!row) fail(404, "Gym unavailable.");
    res.json({ ok: true });
  }),
);
const { managers, report, workbook } = require("../services/reporting");
const gymById = wrap(async (req, res, next) => {
  req.gym = await Gym.findById(req.params.id);
  if (!req.gym) fail(404, "Gym unavailable.");
  next();
});
managers(
  router,
  "/gyms/:g",
  wrap(async (req, res, next) => {
    req.gym = await Gym.findById(req.params.g);
    if (!req.gym) fail(404, "Gym unavailable.");
    next();
  }),
);
router.get(
  "/gyms/:id/report",
  gymById,
  wrap(async (req, res) => res.json(await report(req.gym, req.query, true))),
);
router.get(
  "/gyms/:id/export",
  gymById,
  wrap(async (req, res) => {
    const g = req.gym,
      { start, end, ...sheets } = await report(g, req.query, true);
    await Gym.updateOne(
      { _id: g.id },
      { $push: { audit: event(req.user.id, "Admin exported gym workbook") } },
    );
    await workbook(res, "gym-" + g.id, {
      Profile: [
        {
          id: g.id,
          name: g.name,
          address: g.address,
          city: g.city,
          locality: g.locality,
          hours: g.hours,
          contact: g.contact,
          facilities: g.amenities.join(", "),
          timezone: g.zone,
          status: g.status,
          start,
          end,
        },
      ],
      Roles: g.roles.map((r) => ({
        name: r.name,
        id: r.id,
        permissions: r.permissions.join(", "),
      })),
      Staff: g.staff.map((p) => p.toObject()),
      ...sheets,
    });
  }),
);
router.get(
  "/users/:id/export",
  wrap(async (req, res) => {
    const u = await MemberAccount.findOne({ _id: req.params.id });
    if (!u) fail(404, "User unavailable.");
    const links = await records({ user: u.id });
    await u.updateOne(
      {
        $push: { audit: event(req.user.id, "Admin exported account workbook") },
      },
    );
    await workbook(res, "account-" + u.memberId, {
      Account: [
        { name: u.name, email: u.email, userId: u.memberId, city: u.city },
      ],
      Memberships: links.flatMap((l) =>
        l.periods.map((p) => ({
          gym: l.gymName,
          member: l.gymMemberId,
          plan: p.plan,
          start: p.start,
          end: p.end,
          status: p.status,
          price: p.price,
          currency: p.currency,
        })),
      ),
      Attendance: (await Visit.find({ user: u.id, kind: "gym" })).map((v) => ({
        gym: v.name,
        date: v.date,
      })),
    });
  }),
);
module.exports = router;

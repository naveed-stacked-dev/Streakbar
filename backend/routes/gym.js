const router = require("express").Router();
const {
  permit,
  rights,
  managers,
  report,
  workbook,
} = require("../services/reporting");
const crypto = require("node:crypto");
const { GymAccount, MemberAccount } = require("../models");
const { Gym, Link, Diet, Visit, Assignment } = require("../models");
const { auth, wrap, staff, fail, limit } = require("../middleware/auth");
const { z, str, date, email, profile } = require("../validation");
const {
  event,
  enroll,
  records,
  metrics,
  checkin,
} = require("../controllers/membership");
const { localDate, offset } = require("../services/time");
const cache = require("../services/cache");
const desk = staff("owner", "receptionist"),
  owner = staff("owner"),
  trainer = staff("trainer");
router.use(auth, (req, res, next) => req.sessionPortal !== "gym" ? fail(403, "Gym portal sign-in required.") : next());
router.post(
  "/invitations/:id",
  wrap(async (req, res) => {
    const accept = z.boolean().parse(req.body.accept);
    const g = await Gym.findOne({
      _id: req.params.id,
      "invites.user": req.user.id,
    });
    if (!g) fail(404, "Invitation unavailable.");
    const invite = g.invites.find((i) => i.user === req.user.id);
    const push = {
      audit: event(
        req.user.id,
        accept ? "Staff invitation accepted" : "Staff invitation declined",
      ),
    };
    if (accept) push.staff = { user: req.user.id, role: invite.role };
    const r = await Gym.updateOne(
      {
        _id: g.id,
        invites: { $elemMatch: { user: req.user.id, role: invite.role } },
        "staff.user": { $ne: req.user.id },
      },
      { $pull: { invites: { user: req.user.id } }, $push: push },
    );
    if (!r.modifiedCount) fail(409, "Invitation changed. Refresh the portal.");
    res.json({ ok: true });
  }),
);
router.post(
  "/",
  wrap(async (req, res) => {
    const b = profile.parse(req.body);
    res.json(
      await Gym.create({
        ...b,
        status: "pending",
        staff: [{ user: req.user.id, role: "owner" }],
        audit: [event(req.user.id, "Gym submitted")],
      }),
    );
  }),
);
router.get(
  "/:g/dashboard",
  desk,
  wrap(async (req, res) => {
    const day = localDate(new Date(), req.gym.zone),
      start = date.parse(req.query.start || offset(day, -6)),
      end = date.parse(req.query.end || day);
    if (start > end) fail(400, "Start date must precede end date.");
    const staffUsers = await GymAccount.find({
      _id: { $in: [...req.gym.staff, ...req.gym.invites].map((s) => s.user) },
    }, "name email");
    res.json({
      gym: req.gym,
      invites: req.gym.invites.map((s) => ({
        ...s.toObject(),
        name: staffUsers.find((u) => u.id === s.user)?.name,
      })),
      staff: req.gym.staff.map((s) => ({
        ...s.toObject(),
        name: staffUsers.find((u) => u.id === s.user)?.name,
        email: staffUsers.find((u) => u.id === s.user)?.email,
      })),
      ...(await metrics(req.gym, start, end)),
      assignments: (
        await Assignment.find({
          revokedAt: null,
          gym: req.gym.id,
          effective: { $lte: day },
        }).sort({ effective: -1, createdAt: -1 })
      ).map((a) => ({
        user: a.user,
        name: a.content.name,
        kind: a.content.kind,
        effective: a.effective,
      })),
    });
  }),
);
router.put(
  "/:g/profile",
  owner,
  wrap(async (req, res) => {
    const b = profile.omit({ zone: true }).parse(req.body);
    await Gym.updateOne(
      { _id: req.gym.id },
      {
        $set: b,
        $push: { audit: event(req.user.id, "Gym profile updated") },
      },
    );
    res.json({ ok: true });
  }),
);
router.use("/:g/photo", owner, require("./gymPhotos"));
router.post(
  "/:g/staff",
  permit("staff"),
  wrap(async (req, res) => {
    const b = z
      .object({ email, role: z.enum(["receptionist", "trainer"]) })
      .parse(req.body);
    const u = await GymAccount.findOne({ email: b.email });
    if (!u) fail(404, "Ask the staff member to create an account first.");
    const updated = await Gym.updateOne(
      {
        _id: req.gym.id,
        "staff.user": { $ne: u.id },
        "invites.user": { $ne: u.id },
      },
      {
        $push: {
          invites: { user: u.id, role: b.role },
          audit: event(req.user.id, "Invited " + b.role + " to " + u.id),
        },
      },
    );
    if (!updated.modifiedCount)
      fail(409, "This person already has a staff role.");
    res.json({ ok: true });
  }),
);
router.delete(
  "/:g/staff/:u",
  permit("staff"),
  wrap(async (req, res) => {
    await Gym.updateOne(
      { _id: req.gym.id },
      {
        $pull: {
          invites: { user: req.params.u },
          staff: { user: req.params.u, role: { $ne: "owner" } },
        },
        $push: { audit: event(req.user.id, "Revoked staff " + req.params.u) },
      },
    );
    await Link.updateMany(
      { gym: req.gym.id, trainer: req.params.u },
      { $unset: { trainer: 1 } },
    );
    res.json({ ok: true });
  }),
);
const identifierFields = {
  userId: str
    .toUpperCase()
    .regex(require("../services/identity").userIdPattern)
    .optional(),
  gymMemberId: str.toUpperCase().optional(),
};
const oneIdentifier = (b) => Boolean(b.userId) !== Boolean(b.gymMemberId);
router.get(
  "/:g/lookup",
  permit("enroll"),
  limit("lookup", 30, 60),
  wrap(async (req, res) => {
    const id = z
      .object(identifierFields)
      .refine(oneIdentifier)
      .parse(req.query);
    const membership = id.gymMemberId
      ? (await records({ gym: req.gym.id, gymMemberId: id.gymMemberId }))[0]
      : null;
    if (id.gymMemberId && !membership)
      fail(404, "No member matches that ID at this gym.");
    const user = await MemberAccount.findOne(
      membership ? { _id: membership.user } : { memberId: id.userId },
      "name phone",
    );
    if (!user && !membership?.manual)
      fail(404, "No account matches that global user ID.");
    if (
      !membership &&
      (await Link.exists({
        gym: req.gym.id,
        user: user.id,
        "periods.0": { $exists: true },
      }))
    )
      fail(
        409,
        "Already enrolled here. Find the gym member ID in Members or My gym.",
      );
    const periods = membership?.periods || [];
    const latest = periods.at(-1);
    res.json({
      manual: membership?.manual === true,
      address: latest?.address,
      name: latest?.fullName || user?.name,
      phone: latest?.phone || user?.phone,
      periods: periods.map(({ plan, start, end, status }) => ({
        plan,
        start,
        end,
        status,
      })),
      totalDays: periods
        .filter((p) => p.state === "accepted")
        .reduce(
          (sum, p) =>
            sum + (Date.parse(p.end) - Date.parse(p.start)) / 86400000 + 1,
          0,
        ),
    });
  }),
);
const offer = z.object({
  description: z.string().max(1500).optional(),
  name: str,
  inclusions: z.array(z.string().trim().min(1).max(80)).max(40)
    .refine(values => new Set(values.map(v => v.toLowerCase())).size === values.length, "Duplicate inclusion.")
    .optional(),
  price: z.number().nonnegative().max(1e8).multipleOf(0.01),
  currency: z.literal("INR").default("INR"),
  duration: z.number().int().min(1).max(120),
  unit: z.enum(["days", "weeks", "months"]),
  archived: z.boolean().default(false),
});
router.post(
  "/:g/plans",
  permit("plans"),
  wrap(async (req, res) => {
    const id = z.string().uuid().optional().parse(req.body?.requestId) || crypto.randomUUID();
    const plan = { ...offer.parse(req.body), id };
    const result = await Gym.updateOne(
      { _id: req.gym.id, "offers.id": { $ne: id } },
      {
        $push: {
          offers: plan,
          audit: event(req.user.id, "Created plan " + plan.name),
        },
      },
    );
    if (!result.matchedCount) {
      const gym = await Gym.findOne({ _id: req.gym.id, "offers.id": id }, { "offers.$": 1 });
      if (!gym) fail(404, "Gym unavailable.");
      return res.json(gym.offers[0]);
    }
    res.json(plan);
  }),
);
router.put(
  "/:g/plans/:id",
  permit("plans"),
  wrap(async (req, res) => {
    const previous = req.gym.offers.find(p => p.id === req.params.id);
    if (!previous) fail(404, "Plan unavailable.");
    const plan = { ...offer.parse(req.body), id: previous.id };
    if (!plan.inclusions) plan.inclusions = previous.inclusions;
    const result = await Gym.updateOne(
      { _id: req.gym.id, "offers.id": plan.id },
      {
        $set: { "offers.$": plan },
        $push: { audit: event(req.user.id, "Updated plan " + plan.name) },
      },
    );
    if (!result.matchedCount) fail(404, "Plan unavailable.");
    res.json(plan);
  }),
);
router.delete(
  "/:g/plans/:id",
  permit("plans"),
  wrap(async (req, res) => {
    const plan = req.gym.offers.find(p => p.id === req.params.id);
    if (!plan) fail(404, "Plan unavailable.");
    const result = await Gym.updateOne(
      { _id: req.gym.id, "offers.id": plan.id },
      {
        $pull: { offers: { id: plan.id } },
        $push: { audit: event(req.user.id, "Deleted plan " + plan.name) },
      },
    );
    if (!result.matchedCount) fail(404, "Plan unavailable.");
    res.json({ ok: true });
  }),
);
router.get(
  "/:g/expiry",
  permit("enroll"),
  wrap(async (req, res) => {
    const plan = req.gym.offers.find(
      (p) => p.id === req.query.planId && !p.archived,
    );
    if (!plan) fail(404, "Plan unavailable.");
    res.json({
      end: require("../services/plans").expiry(
        date.parse(req.query.start),
        plan.duration,
        plan.unit,
      ),
    });
  }),
);
router.post(
  "/:g/enroll",
  permit("enroll"),
  limit("enroll", 40, 60),
  wrap(async (req, res) => {
    const b = z
      .object({
        ...identifierFields,
        manual: z.literal(true).optional(),
        address: z.string().trim().min(1).max(500),
        planId: str,
        fullName: str.min(2),
        phone: z.string().regex(/^\+?[0-9][0-9 ()-]{5,20}[0-9]$/),
        start: date,

        details: z.string().max(500).default(""),
      })
      .refine((b) =>
        b.manual ? !b.gymMemberId && !b.userId : oneIdentifier(b),
      )
      .parse(req.body);
    res.json(await enroll(req.gym, req.user.id, b));
  }),
);
router.post(
  "/:g/cancel/:id",
  desk,
  wrap(async (req, res) => {
    const row = await Link.updateOne(
      {
        gym: req.gym.id,
        periods: { $elemMatch: { id: req.params.id, state: "accepted" } },
      },
      {
        $set: { "periods.$.state": "cancelled" },
        $push: {
          audit: event(req.user.id, "Cancelled subscription " + req.params.id),
        },
      },
    );
    if (!row.modifiedCount) fail(404, "Subscription unavailable.");
    res.json({ ok: true });
  }),
);
router.post(
  "/:g/qr",
  desk,
  wrap(async (req, res) => {
    const code = "gym-" + crypto.randomBytes(5).toString("hex").toUpperCase();
    await cache.set("streakbar:scan:" + code, req.gym.id, 45);
    res.json({ code, seconds: 45 });
  }),
);
router.post(
  "/:g/manual",
  desk,
  limit("manual", 60, 60),
  wrap(async (req, res) => {
    const b = z
        .object({ gymMemberId: str.toUpperCase(), reason: str })
        .parse(req.body),
      link = await Link.findOne({
        gym: req.gym.id,
        gymMemberId: b.gymMemberId,
      });
    if (!link) fail(404, "Member unavailable.");
    res.json(await checkin(link.user, req.gym, "gym", req.user.id, b.reason));
  }),
);
router.put(
  "/:g/attendance/:id",
  desk,
  wrap(async (req, res) => {
    const b = z
      .object({ at: z.string().datetime(), reason: str })
      .parse(req.body);
    const at = new Date(b.at),
      v = await Visit.findOne({
        _id: req.params.id,
        place: req.gym.id,
        kind: "gym",
      });
    if (!v) fail(404, "Visit unavailable.");
    if (at > new Date() || localDate(at, req.gym.zone) !== v.date)
      fail(400, "Choose a past time on the same local visit date.");
    const result = await Visit.updateOne(
      { _id: v.id, at: v.at },
      {
        $set: { at },
        $push: {
          audit: event(
            req.user.id,
            "Corrected visit time from " +
              v.at.toISOString() +
              " to " +
              at.toISOString() +
              " ? " +
              b.reason,
          ),
        },
      },
    );
    if (!result.modifiedCount) fail(409, "Visit changed. Refresh and retry.");
    res.json({ ok: true });
  }),
);
router.put(
  "/:g/assignment",
  owner,
  wrap(async (req, res) => {
    const b = z.object({ user: str, trainer: str }).parse(req.body);
    if (
      !req.gym.staff.some((s) => s.user === b.trainer && s.role === "trainer")
    )
      fail(400, "Choose a trainer from this gym.");
    const r = await Link.updateOne(
      { gym: req.gym.id, user: b.user, "periods.state": "accepted" },
      {
        $set: { trainer: b.trainer },
        $push: { audit: event(req.user.id, "Assigned trainer " + b.trainer) },
      },
    );
    if (!r.matchedCount) fail(404, "Linked member unavailable.");
    res.json({ ok: true });
  }),
);
router.get(
  "/:g/assigned",
  trainer,
  wrap(async (req, res) => {
    const rows = await records({
      gym: req.gym.id,
      trainer: req.user.id,
      "periods.state": "accepted",
    });
    res.json({
      rows: rows.map((r) => ({
        user: r.user,
        name: r.name,
        gymMemberId: r.gymMemberId,
      })),
      diets: await Diet.find({
        gym: req.gym.id,
        user: { $in: rows.map((r) => r.user) },
      }).sort({ createdAt: -1 }),
    });
  }),
);
router.post(
  "/:g/diets",
  trainer,
  wrap(async (req, res) => {
    const b = z
      .object({
        user: str,
        effective: date,
        published: z.boolean(),
        meals: z
          .array(z.object({ name: str, portion: str }))
          .min(1)
          .max(30),
        notes: z.string().max(2000),
      })
      .parse(req.body);
    if (
      !(await Link.exists({
        gym: req.gym.id,
        user: b.user,
        trainer: req.user.id,
        "periods.state": "accepted",
      }))
    )
      fail(403, "This member is not assigned to you.");
    const diet = await Diet.create({
      ...b,
      gym: req.gym.id,
      author: req.user.id,
    });
    if (diet.published)
      await require("../services/notices").notify(
        b.user,
        req.gym.id,
        "user",
        diet.id,
        "Diet plan updated",
        req.gym.name,
        "Diet plans",
        "diet",
      );
    res.json(diet);
  }),
);
router.get(
  "/:g/access",
  wrap(async (req, res) => {
    const g = await Gym.findOne({
      _id: req.params.g,
      "staff.user": req.user.id,
    });
    if (!g) fail(403, "Gym access required.");
    res.json({
      permissions: rights(g, req.user.id),
      gym: { _id: g.id, name: g.name, offers: g.offers },
    });
  }),
);
managers(router, "/:g", owner);
router.get(
  "/:g/report",
  permit("roster"),
  wrap(async (req, res) =>
    res.json(
      await report(
        req.gym,
        req.query,
        rights(req.gym, req.user.id).includes("analytics"),
      ),
    ),
  ),
);
router.get(
  "/:g/export",
  permit("export"),
  wrap(async (req, res) => {
    const keys = rights(req.gym, req.user.id);
    if (!keys.includes("roster")) fail(403, "Roster access required.");
    const { start, end, ...sheets } = await report(
      req.gym,
      req.query,
      keys.includes("analytics"),
    );
    await Gym.updateOne(
      { _id: req.gym.id },
      {
        $push: {
          audit: event(
            req.user.id,
            "Workbook exported " + start + " to " + end,
          ),
        },
      },
    );
    await workbook(res, "gym-" + req.gym.id, sheets);
  }),
);
router.use((req, res) => res.sendStatus(404));
module.exports = router;

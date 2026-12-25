const router = require("express").Router(),
  { Gym, Template, Assignment, Link, Day } = require("../models"),
  { auth, fail, wrap } = require("../middleware/auth"),
  { rights } = require("../services/reporting"),
  { z, str, date, item } = require("../validation"),
  { localDate } = require("../services/time"),
  { notify } = require("../services/notices"),
  { today } = require("../services/workout"),
  { randomUUID } = require("node:crypto");
const data = z
  .object({
    name: str,
    description: z.string().max(2000),
    kind: z.enum(["diet", "workout"]),
    goals: z.array(z.enum(["bulk", "lean", "weight loss"])),
    weight: str,
    difficulty: z.enum(["beginner", "intermediate", "advanced"]),
    focus: z.enum(["cardio", "strength", "both"]),
    meals: z.array(z.object({ name: str, portion: str })).max(50),
    notes: z.string().max(2000),
    schedule: z
      .array(
        z.object({
          day: z.number().int().min(0).max(6),
          items: z.array(item).max(80),
        }),
      )
      .max(7),
    status: z.enum(["draft", "published", "archived"]),
  })
  .refine(
    (b) =>
      b.kind === "diet"
        ? b.meals.length > 0
        : b.schedule.some((d) => d.items.length),
    "Add meals or scheduled exercises",
  );
async function eligible(user) {
  const records = await Assignment.find({ user })
      .sort({ effective: -1, createdAt: -1 })
      .lean(),
    gyms = await Gym.find({ _id: { $in: records.map((a) => a.gym) } }),
    links = await Link.find({ user }),
    seen = new Set();
  return records.filter((a) => {
    const g = gyms.find((g) => g.id === a.gym);
    if (!g) return false;
    const d = localDate(new Date(), g.zone),
      key = g.id + a.content.kind;
    if (
      a.effective > d ||
      seen.has(key) ||
      !links.some(
        (l) =>
          l.gym === g.id &&
          l.periods.some(
            (p) => p.state === "accepted" && p.start <= d && d <= p.end,
          ),
      )
    )
      return false;
    seen.add(key);
    a.gymName = g.name;
    return true;
  });
}
router.use(auth);
router.get(
  "/mine",
  wrap(async (req, res) => res.json(await eligible(req.user.id))),
);
router.put(
  "/source",
  wrap(async (req, res) => {
    const source = str.parse(req.body.source),
      user = req.user.id,
      date = localDate(new Date(), req.user.zone),
      day = await today(user, date),
      old = day.source || "personal";
    if (old === source) return res.json({ ok: true });
    const weekday = new Date(date + "T12:00Z").getUTCDay();
    let items;
    if (source !== "personal") {
      const assignment = (await eligible(user)).find(
        (a) => a._id === source && a.content.kind === "workout",
      );
      if (!assignment) fail(403, "An active assignment is required.");
      items = assignment.content.schedule
        .filter((d) => d.day === weekday)
        .flatMap((d) => d.items)
        .map((i) => ({ ...i, id: randomUUID(), done: false }));
    }
    const banks = { ...(day.banks || {}), [old]: day.items.toObject() };
    items = banks[source] || items || [];
    const updated = await Day.updateOne(
      { _id: day.id, updatedAt: day.updatedAt },
      { $set: { banks, source, items } },
    );
    if (!updated.modifiedCount)
      fail(409, "Session changed. Refresh and retry.");
    res.json({ ok: true });
  }),
);
router.use(
  "/:g",
  wrap(async (req, res, next) => {
    const g = await Gym.findById(req.params.g);
    if (!g) fail(403, "Gym access required.");
    const grant = g.staff.find((s) => s.user === req.user.id);
    if (
      !grant ||
      (grant.role !== "trainer" && !rights(g, req.user.id).includes("plans"))
    )
      fail(403, "Plan management required.");
    req.gym = g;
    req.scope = {
      gym: g.id,
      ...(grant.role === "trainer" ? { trainer: req.user.id } : {}),
    };
    next();
  }),
);
router.get(
  "/:g",
  wrap(async (req, res) => {
    const links = await Link.find({
      ...req.scope,
      "periods.state": "accepted",
    });
    const users = await require("../models")
      .User.find({ _id: { $in: links.map((l) => l.user) } })
      .select("name memberId");
    res.json({
      templates: await Template.find({ gym: req.gym.id }),
      members: users,
      assignments: await Assignment.find({
        gym: req.gym.id,
        user: { $in: users.map((u) => u.id) },
      }).sort({ effective: -1, createdAt: -1 }),
    });
  }),
);
router.post(
  "/:g",
  wrap(async (req, res) => {
    const content = data.parse(req.body);
    res.json(await Template.create({ gym: req.gym.id, content }));
  }),
);
router.put(
  "/:g/:id",
  wrap(async (req, res) => {
    const content = data.parse(req.body);
    const t = await Template.findOneAndUpdate(
      { _id: req.params.id, gym: req.gym.id },
      { $set: { content } },
      { new: true },
    );
    if (!t) fail(404, "Template unavailable.");
    res.json(t);
  }),
);
router.post(
  "/:g/:id/assign",
  wrap(async (req, res) => {
    const { user, effective } = z
      .object({ user: str, effective: date })
      .parse(req.body);
    if (
      !(await Link.exists({ ...req.scope, user, "periods.state": "accepted" }))
    )
      fail(403, "Choose an authorized linked member.");
    const t = await Template.findOne({
      _id: req.params.id,
      gym: req.gym.id,
      "content.status": "published",
    });
    if (!t) fail(404, "Choose a published template.");
    const a = await Assignment.create({
      gym: req.gym.id,
      user,
      template: t.id,
      effective,
      content: t.content,
    });
    await notify(
      user,
      req.gym.id,
      "user",
      a.id,
      "Training plan assigned",
      t.content.name,
      "Plans",
      "assignment",
    );
    res.json(a);
  }),
);
module.exports = router;

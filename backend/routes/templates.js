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
const { eligible } = require("../services/assignments");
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

    const weekday = new Date(date + "T12:00Z").getUTCDay();
    const { Week } = require("../models");
    async function schedule(key) {
      if (key === "personal") {
        const week = await Week.findOne({ user, day: weekday });
        return (week?.items || []).map((x) => ({
          ...x.toObject(),
          entryKey: "personal:" + weekday + ":" + x.id,
        }));
      }
      const assignment = (await eligible(user)).find(
        (a) => a._id === key && a.content.kind === "workout",
      );
      if (!assignment) return null;
      return assignment.content.schedule
        .filter((d) => d.day === weekday)
        .flatMap((d) => d.items)
        .map((x, n) => ({ ...x, entryKey: key + ":" + weekday + ":" + n }));
    }
    const planned = await schedule(source);
    if (!planned) fail(403, "An active assignment is required.");
    const previous = source === old ? planned : (await schedule(old)) || [];
    function classify(rows, reference) {
      const used = new Set(rows.map((r) => r.entryKey).filter(Boolean));
      return rows.map((r) => {
        if (r.origin) return r;
        const match = reference.find(
          (x) =>
            !used.has(x.entryKey) &&
            ["name", "sets", "reps", "minutes"].every((k) => x[k] === r[k]),
        );
        if (!match) return { ...r, origin: "custom" };
        used.add(match.entryKey);
        return { ...r, origin: "plan", entryKey: match.entryKey };
      });
    }
    const current = classify(day.items.toObject(), previous);
    const banks = {
      ...(day.banks || {}),
      [old]: current.filter((i) => i.origin !== "custom"),
    };
    const saved = classify(banks[source] || [], planned);
    const custom = new Map(
      [...current, ...saved]
        .filter((i) => i.origin === "custom")
        .map((i) => [i.id, i]),
    );
    const items = [
      ...planned.map((x) => {
        const progress = saved.find((i) => i.entryKey === x.entryKey);
        return {
          ...x,
          id: progress?.id || randomUUID(),
          done: progress?.done || false,
          origin: "plan",
        };
      }),
      ...custom.values(),
    ];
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
    const key = {
      gym: req.gym.id,
      user,
      template: t.id,
      effective,
      version: t.updatedAt,
    };
    let a;
    try {
      a = await Assignment.findOneAndUpdate(
        key,
        { $setOnInsert: { ...key, content: t.content } },
        { new: true, upsert: true, setDefaultsOnInsert: true },
      );
    } catch (e) {
      if (e.code !== 11000) throw e;
      a = await Assignment.findOne(key);
    }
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

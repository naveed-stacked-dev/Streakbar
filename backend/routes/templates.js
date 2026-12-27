const router = require("express").Router(),
  { Gym, Template, Assignment, Link, Day } = require("../models"),
  { auth, fail, wrap } = require("../middleware/auth"),
  { rights } = require("../services/reporting"),
  { z, str, date, item } = require("../validation"),
  { localDate } = require("../services/time"),
  { notify } = require("../services/notices"),
  { activeToday, schedule, classify } = require("../services/workout"),
  { randomUUID } = require("node:crypto");
const number = z.number().finite().nonnegative().max(100000);
const nutrientKeys = ["kcal", "protein", "carbs", "fat"];
const nutrients = z.object(
  Object.fromEntries(nutrientKeys.map((k) => [k, number])),
);
const meal = z
  .object({
    name: str,
    portion: str,
    day: z.string().max(20).optional(),
    food: z.string().max(160).optional(),
    instructions: z.string().max(500).optional(),
    kcal: number.optional(),
    protein: number.optional(),
    carbs: number.optional(),
    fat: number.optional(),
    estimated: z.boolean().optional(),
    mode: z.enum(["estimated", "manual", "unknown"]).optional(),
    quantity: z.number().finite().positive().optional(),
    unit: z
      .enum(["g", "kg", "ml", "L", "cup", "tbsp", "tsp", "serving", "piece"])
      .optional(),
    gramsPerUnit: z.number().positive().finite().optional(),
    reference: nutrients.optional(),
    foodId: z.number().int().positive().optional(),
    portions: z.record(z.number().finite().positive()).optional(),
    customReference: nutrients.partial().optional(),
  })
  .superRefine((row, ctx) => {
    const invalid = (message) => ctx.addIssue({ code: "custom", message });
    if (
      !row.mode &&
      row.quantity == null &&
      !row.unit &&
      row.food?.trim() &&
      /^[1-9]\d*(?:\.\d+)?\s*(g|kg|ml|servings?|pieces?)$/i.test(row.portion) &&
      nutrientKeys.some((k) => row[k] != null)
    )
      return;
    if (!row.mode || !row.food?.trim() || !row.quantity || !row.unit)
      invalid("Choose a food, quantity, unit and nutrition mode.");
    if (
      ![
        "Every day",
        "Monday",
        "Tuesday",
        "Wednesday",
        "Thursday",
        "Friday",
        "Saturday",
        "Sunday",
      ].includes(row.day || "Every day")
    )
      invalid("Choose a valid day.");
    if (
      row.mode === "estimated" &&
      (!row.reference || (!["g", "kg"].includes(row.unit) && !row.gramsPerUnit))
    )
      invalid("A verified reference and portion weight are required.");
    if (row.mode !== "unknown" && nutrientKeys.some((k) => row[k] == null))
      invalid("Complete the nutrition values.");
    if (row.mode === "estimated" && row.reference && row.quantity) {
      const grams =
        row.quantity *
        (row.unit === "kg" ? 1000 : row.unit === "g" ? 1 : row.gramsPerUnit);
      if (
        nutrientKeys.some(
          (k) =>
            Math.abs(
              row[k] -
                ((row.customReference?.[k] ?? row.reference[k]) * grams) / 100,
            ) > 0.051,
        )
      )
        invalid("Nutrition does not match the portion.");
    }
  });
const dietFields = {
  meals: z.array(meal).min(1).max(150),
  name: str,
  notes: z.string().max(2000),
  dietType: z.string().max(80).optional(),
  goal: z.string().max(160).optional(),
  preferences: z.string().max(500).optional(),
  dailyTargets: nutrients.partial().optional(),
  targets: z.string().max(160).optional(),
};
const data = z
  .object({
    ...dietFields,
    name: str,
    description: z.string().max(2000),
    kind: z.enum(["diet", "workout"]),
    goals: z.array(z.enum(["bulk", "lean", "weight loss"])),
    weight: str,
    difficulty: z.enum(["beginner", "intermediate", "advanced"]),
    focus: z.enum(["cardio", "strength", "both"]),
    meals: z.array(meal).max(150),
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
let providerRetry = 0;
const foodCache = new Map();
router.use(auth, (req, res, next) => {
  if (req.sessionPortal === "admin") fail(403, "Training portal required.");
  next();
});
router.use(["/personal", "/mine", "/source"], (req, res, next) => {
  if (req.sessionPortal !== "users") fail(403, "Member portal required.");
  next();
});
router.get(
  "/personal",
  wrap(async (req, res) =>
    res.json(
      await Template.find({ user: req.user.id, gym: { $exists: false } }).sort({
        updatedAt: -1,
      }),
    ),
  ),
);
router.post(
  "/personal",
  wrap(async (req, res) =>
    res.json(
      await Template.create({
        user: req.user.id,
        content: z.object(dietFields).parse(req.body),
      }),
    ),
  ),
);
router.put(
  "/personal/:id",
  wrap(async (req, res) => {
    const plan = await Template.findOneAndUpdate(
      { _id: req.params.id, user: req.user.id, gym: { $exists: false } },
      { $set: { content: z.object(dietFields).parse(req.body) } },
      { new: true },
    );
    if (!plan) fail(404, "Diet plan unavailable.");
    res.json(plan);
  }),
);
router.delete(
  "/personal/:id",
  wrap(async (req, res) => {
    const r = await Template.deleteOne({
      _id: req.params.id,
      user: req.user.id,
      gym: { $exists: false },
    });
    if (!r.deletedCount) fail(404, "Diet plan unavailable.");
    res.json({ ok: true });
  }),
);
router.get(
  "/nutrition",
  require("../middleware/auth").limit("nutrition", 30, 60),
  wrap(async (req, res) => {
    const q = str.parse(req.query.q);
    const cacheKey = q.trim().toLowerCase();
    const cached = foodCache.get(cacheKey);
    if (cached && Date.now() < cached.expires) return res.json(cached.foods);
    const key =
      process.env.USDA_API_KEY ||
      (process.env.NODE_ENV !== "production" && "DEMO_KEY");
    const archive = require("../services/foodArchive").searchArchive(q);
    if (archive.length) return res.json(archive);
    if (!key)
      fail(
        503,
        "Food lookup is unavailable. Choose manual or unknown nutrition.",
      );
    const url = new URL("https://api.nal.usda.gov/fdc/v1/foods/search");
    url.search = new URLSearchParams({
      api_key: key,
      query: q,
      pageSize: "20",
      dataType: "Foundation,SR Legacy",
    }).toString();
    if (Date.now() < providerRetry)
      fail(429, "Food database request limit reached. Try again later.");
    const result = await fetch(url, {
      signal: AbortSignal.timeout(10000),
    }).catch(() => null);
    if (result?.status === 429) providerRetry = Date.now() + 60000;

    if (!result) fail(503, "Food database could not be reached.");
    if (result.status === 429)
      fail(429, "Food database request limit reached. Try again later.");
    if (!result.ok) fail(503, "Food lookup is temporarily unavailable.");
    const { foods } = await result.json();
    const choices = foods.flatMap((f) => {
      const amount = (id, unit) =>
        f.foodNutrients.find(
          (n) => n.nutrientId === id && n.unitName?.toLowerCase() === unit,
        )?.value;
      const reference = {
        kcal:
          amount(1008, "kcal") ?? amount(2048, "kcal") ?? amount(2047, "kcal"),
        protein: amount(1003, "g"),
        carbs: amount(1005, "g"),
        fat: amount(1004, "g"),
      };
      return Object.values(reference).every((n) => Number.isFinite(n) && n >= 0)
        ? [{ id: f.fdcId, name: f.description, reference }]
        : [];
    });
    if (foodCache.size >= 300) foodCache.delete(foodCache.keys().next().value);
    foodCache.set(cacheKey, { foods: choices, expires: Date.now() + 3600000 });
    res.json(choices);
  }),
);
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
      day = await activeToday(user, date),
      old = day.source || "personal";

    const weekday = new Date(date + "T12:00Z").getUTCDay();
    const planned = await schedule(user, weekday, source);
    if (!planned) fail(403, "An active assignment is required.");
    const current = day.items.toObject();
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
        const progress =
          current.find((i) => i.entryKey === x.entryKey) ||
          saved.find((i) => i.entryKey === x.entryKey);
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
    if (req.sessionPortal !== "gym") fail(403, "Gym portal sign-in required.");
    const g = await Gym.findById(req.params.g);
    if (!g) fail(403, "Gym access required.");
    const grant = g.staff.find((s) => s.user === req.user.id);
    if (
      !grant ||
      (grant.role !== "trainer" && !rights(g, req.user.id).includes("plans"))
    )
      fail(403, "Plan management required.");
    req.canWorkout = ["owner", "trainer"].includes(grant.role);
    req.gym = g;
    req.scope = {
      gym: g.id,
      ...(grant.role === "trainer" ? { trainer: req.user.id } : {}),
    };
    next();
  }),
);
function workoutAccess(req) {
  if (!req.canWorkout) fail(403, "Owner or trainer access required.");
}
function activePeriod(day) {
  return {
    periods: {
      $elemMatch: {
        state: "accepted",
        start: { $lte: day },
        end: { $gte: day },
      },
    },
  };
}
function parsePlan(req) {
  const content = data.parse(req.body);
  if (content.kind === "workout") {
    workoutAccess(req);
    const days = new Set(),
      ids = new Set();
    for (const row of content.schedule) {
      if (days.has(row.day)) fail(400, "Duplicate weekday.");
      days.add(row.day);
      for (const exercise of row.items) {
        exercise.id ||= randomUUID();
        if (ids.has(exercise.id)) fail(400, "Duplicate exercise ID.");
        ids.add(exercise.id);
      }
    }
  }
  return content;
}
router.get(
  "/:g",
  wrap(async (req, res) => {
    const kind = z.enum(["diet", "workout"]).optional().parse(req.query.kind);
    if (kind === "workout") workoutAccess(req);
    const day = localDate(new Date(), req.gym.zone);
    const filter =
      kind || !req.canWorkout ? { "content.kind": kind || "diet" } : {};
    const links = await Link.find({
      ...req.scope,
      ...(kind === "workout"
        ? activePeriod(day)
        : { "periods.state": "accepted" }),
    });
    const users = await require("../models").MemberAccount.find({ _id: { $in: links.map((l) => l.user) } }, "name memberId");
    res.json({
      day,
      templates: await Template.find({ gym: req.gym.id, ...filter }).sort({
        updatedAt: -1,
      }),
      members: users,
      assignments: await Assignment.find({
        revokedAt: null,
        gym: req.gym.id,
        ...filter,
        user: { $in: users.map((u) => u.id) },
      }).sort({ effective: -1, createdAt: -1 }),
    });
  }),
);
router.post(
  "/:g",
  wrap(async (req, res) => {
    const content = parsePlan(req);
    res.json(await Template.create({ gym: req.gym.id, content }));
  }),
);
router.put(
  "/:g/:id",
  wrap(async (req, res) => {
    const content = parsePlan(req);
    const t = await Template.findOneAndUpdate(
      { _id: req.params.id, gym: req.gym.id, "content.kind": content.kind },
      { $set: { content } },
      { new: true },
    );
    if (!t) fail(404, "Template unavailable.");
    // Keep the assignment ID stable for tracking. Drafts and archives retain the last published schedule.
    if (content.kind === "workout" && content.status === "published") {
      await Assignment.updateMany(
        {
          revokedAt: null,
          gym: req.gym.id,
          template: t.id,
          "content.kind": "workout",
          $or: [
            { publishedAt: { $exists: false } },
            { publishedAt: { $lt: t.updatedAt } },
          ],
        },
        { $set: { content, publishedAt: t.updatedAt } },
      );
    }
    res.json(t);
  }),
);
router.delete(
  "/:g/:id/assign/:user",
  wrap(async (req, res) => {
    workoutAccess(req);
    const { user, id } = req.params;
    const day = localDate(new Date(), req.gym.zone);
    if (!(await Link.exists({ ...req.scope, user, ...activePeriod(day) })))
      fail(403, "Choose an authorized active member.");

    // Retire superseded workouts too, so an older plan cannot become active again.
    const scope = {
      gym: req.gym.id,
      user,
      "content.kind": "workout",
      effective: { $lte: day },
      revokedAt: null,
    };
    const records = await Assignment.find(scope)
      .select("template")
      .sort({ effective: -1, createdAt: -1 });
    if (records[0]?.template !== id)
      fail(409, "Workout assignment changed. Refresh and try again.");
    await Assignment.updateMany(
      { ...scope, _id: { $in: records.map((row) => row.id) } },
      { $set: { revokedAt: new Date() } },
    );
    res.json({ ok: true });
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
    if (t.content.kind === "workout") {
      workoutAccess(req);
      if (
        !(await Link.exists({ ...req.scope, user, ...activePeriod(effective) }))
      )
        fail(403, "Choose a member enrolled on the start date.");
    }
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
        {
          $unset: { revokedAt: 1 },
          $setOnInsert: {
            ...key,
            publishedAt: t.updatedAt,
            content: t.content,
          },
        },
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
      "Workouts",
      "assignment",
    );
    res.json(a);
  }),
);
module.exports = router;

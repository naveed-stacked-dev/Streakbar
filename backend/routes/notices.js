const router = require("express").Router(),
  { Gym, Notice } = require("../models"),
  { wrap, auth, fail } = require("../middleware/auth"),
  { reminders } = require("../services/notices");
router.use(
  auth,
  wrap(async (req, res, next) => {
    const id = req.query.gym;
    let gym;
    if (id) {
      gym = await Gym.findOne({ _id: id, "staff.user": req.user.id });
      if (!gym) fail(403, "Gym access required.");
    }
    const role = gym?.staff.find((s) => s.user === req.user.id)?.role;
    req.scope = {
      recipient: req.user.id,
      scope: gym ? "gym" : "user",
      expires: { $gt: new Date() },
      ...(gym ? { gym: gym.id } : {}),
      ...(gym && !["owner", "receptionist"].includes(role)
        ? { type: "role" }
        : {}),
    };
    req.target = gym;
    next();
  }),
);
router.get(
  "/",
  wrap(async (req, res) => {
    if (
      !req.target ||
      ["owner", "receptionist"].includes(
        req.target.staff.find((s) => s.user === req.user.id)?.role,
      )
    )
      await reminders(req.user.id, req.target);
    res.json(await Notice.find(req.scope).sort({ createdAt: -1 }));
  }),
);
router.put(
  "/:id",
  wrap(async (req, res) => {
    const query = {
      ...req.scope,
      ...(req.params.id === "all" ? {} : { _id: req.params.id }),
    };
    if (req.params.id !== "all" && !(await Notice.exists(query)))
      fail(404, "Notification unavailable.");
    await Notice.updateMany(
      { ...query, read: null },
      { $set: { read: new Date() } },
    );
    res.json({ ok: true });
  }),
);
module.exports = router;

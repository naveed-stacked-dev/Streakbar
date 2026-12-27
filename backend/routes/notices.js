const router = require("express").Router(),
  { Gym, Notice } = require("../models"),
  { wrap, auth, fail } = require("../middleware/auth"),
  { reminders, canSeeMembershipNotices } = require("../services/notices");
router.use(
  auth,
  wrap(async (req, res, next) => {
    const id = req.query.gym;
    if (!id && req.sessionPortal !== "users") fail(403, "Member portal required.");
    let gym;
    if (id) {
      if (req.sessionPortal !== "gym") fail(403, "Gym portal sign-in required.");
      gym = await Gym.findOne({ _id: id, "staff.user": req.user.id });
      if (!gym) fail(403, "Gym access required.");
    }

    req.scope = {
      recipient: req.user.id,
      scope: gym ? "gym" : "user",
      expires: { $gt: new Date() },
      ...(gym ? { gym: gym.id } : {}),
      ...(gym && !canSeeMembershipNotices(gym, req.user.id)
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
    if (!req.target || canSeeMembershipNotices(req.target, req.user.id))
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

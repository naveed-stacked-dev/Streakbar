const router = require("express").Router();
const { User, Gym, Link, Visit } = require("../models");
const { auth, wrap, fail } = require("../middleware/auth");
const { z } = require("../validation");
const { event, records } = require("../controllers/membership");
router.use(auth, (req, res, next) => {
  if (!req.user.admin)
    return res.status(403).json({ error: "Platform admin access required." });
  next();
});
router.post("/gyms", wrap(async (req,res)=>{
  const {profile,email}=require("../validation");
  const input=profile.extend({ownerEmail:email,requestId:z.string().uuid()}).parse(req.body);
  const {ownerEmail,requestId,...fields}=input;
  const owner=await User.findOne({email:ownerEmail});
  if(!owner) fail(404,"Ask the owner to register their account first.");
  const id="GYM-"+requestId.toUpperCase();
  const gym=await Gym.findOneAndUpdate({_id:id},{$setOnInsert:{...fields,status:"approved",staff:[{user:owner.id,role:"owner"}],audit:[event(req.user.id,"Gym created and owner linked")]}},{upsert:true,new:true});
  res.json(gym);
}));
router.get(
  "/",
  wrap(async (req, res) => {
    const [users, gyms, links, visits] = await Promise.all([
      User.find().select("name email memberId city"),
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
  "/gyms/:id",
  wrap(async (req, res) => {
    const gym = await Gym.findById(req.params.id);
    if (!gym) fail(404, "Gym unavailable.");
    res.json({
      gym,
      links: await records({ gym: gym.id }),
      visits: await Visit.find({ kind: "gym", place: gym.id }).sort({ at: -1 }),
    });
  }),
);
router.get(
  "/users/:id",
  wrap(async (req, res) => {
    const user = await User.findById(req.params.id);
    if (!user) fail(404, "Account unavailable.");
    res.json({
      user,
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
module.exports = router;

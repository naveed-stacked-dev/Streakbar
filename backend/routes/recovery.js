const router = require("express").Router();
const { createHash, randomBytes } = require("node:crypto");
const bcrypt = require("bcryptjs");
const accounts = require("../services/accounts");
const { wrap, fail, limit } = require("../middleware/auth");
const { z, email, password } = require("../validation");
const cache = require("../services/cache");
const { resetLink, sendNotice } = require("../services/accountMail");

const digest = (value) => createHash("sha256").update(value).digest("hex");
const portalFor = (req) =>
  z.enum(["users", "gym"]).parse(req.get("X-Streakbar-Portal") || "users");
const clearReset = { resetDigest: 1, resetExpires: 1, resetPortal: 1 };

router.post(
  "/forgot-password",
  limit("forgot", 30, 900),
  wrap(async (req, res) => {
    const body = z.object({ email }).strict().parse(req.body);
    const portal = portalFor(req);
    const attempts = await cache.increment(
      "streakbar:forgot:" + digest(body.email),
      900,
    );
    if (attempts <= 5) {
      const token = randomBytes(32).toString("hex");
      const resetDigest = digest(token);
      const link = resetLink(portal, token);
      const account = await accounts.lookup({ email: body.email }, "_id");
      const user = account && await account.constructor.findOneAndUpdate(
        { email: body.email, password: { $type: "string" } },
        {
          $set: {
            resetDigest,
            resetPortal: portal,
            resetExpires: new Date(Date.now() + 30 * 60000),
          },
        },
      ).select("email");
      if (user) {
        // Keep the public response independent of SMTP latency and recipient status.
        void sendNotice(user.email, "reset", link)
          .then(async (sent) => {
            if (!sent)
              await user.constructor.updateOne(
                { _id: user.id, resetDigest },
                { $unset: clearReset },
              );
          })
          .catch(() =>
            console.error("Unable to clear undelivered password reset."),
          );
      }
    }
    res.set("Cache-Control", "no-store").status(202).json({ ok: true });
  }),
);

router.post(
  "/reset-password",
  limit("reset", 30, 900),
  wrap(async (req, res) => {
    const body = z
      .object({ token: z.string().regex(/^[a-f0-9]{64}$/), password })
      .strict()
      .parse(req.body);
    const query = {
      resetDigest: digest(body.token),
      resetPortal: portalFor(req),
    };
    const invalid = () =>
      fail(
        400,
        "This reset link has expired or has already been used. Request a new link.",
      );
    const account = await accounts.resetAccount({ ...query, resetExpires: { $gt: new Date() } });
    if (!account)
      invalid();
    const hash = await bcrypt.hash(body.password, 12);
    const user = await account.constructor.findOneAndUpdate(
      { ...query, resetExpires: { $gt: new Date() } },
      {
        $set: { password: hash },
        $unset: clearReset,
        $inc: { credentialVersion: 1 },
      },
    ).select("email");
    if (!user) invalid();
    await sendNotice(user.email, "changed");
    res.set("Cache-Control", "no-store").json({ ok: true });
  }),
);
module.exports = router;

const { getApps, initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const accounts = require("./accounts");
const { MemberAccount } = require("../models");
const { fail } = require("../middleware/auth");
const { withUserId } = require("./identity");

async function verify(idToken) {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  if (!projectId) fail(503, "Google sign-in has not been configured.");
  const app =
    getApps().find((app) => app.name === "member-login") ||
    initializeApp({ projectId }, "member-login");
  try {
    return await getAuth(app).verifyIdToken(idToken);
  } catch {
    fail(401, "Google sign-in could not be verified. Please try again.");
  }
}

async function memberForGoogle(claims, zone) {
  if (
    !claims.uid ||
    !claims.email ||
    claims.email_verified !== true ||
    claims.firebase?.sign_in_provider !== "google.com"
  ) {
    fail(401, "A verified Google account is required.");
  }
  const googleUid = claims.uid;
  const email = claims.email.toLowerCase();
  const name = claims.name || email.split("@")[0];
  for (let attempt = 0; attempt < 3; attempt++) {
    const linked = await MemberAccount.findOne({ googleUid }).select("+credentialVersion");
    if (linked) return { user: linked, created: false };
    try {
      const existing = await MemberAccount.findOneAndUpdate(
        { email, googleUid: null },
        { $set: { googleUid } },
        { new: true },
      ).select("+credentialVersion");
      if (existing) return { user: existing, created: false };
      const user = await withUserId(name, (memberId) =>
        accounts.create({
          googleUid,
          memberId,
          name,
          email,
          zone,
          city: "",
        }),
      );
      await require("./accountMail").sendNotice(user.email, "welcome", "users");
      return { user, created: true };
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
  }
  fail(409, "This email is already linked to another Google account.");
}

module.exports = { verify, memberForGoogle };

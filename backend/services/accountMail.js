const nodemailer = require("nodemailer");

const messages = {
  welcome: [
    "Welcome to StreakBar",
    "Your StreakBar account is ready. You can now sign in with your account email.",
  ],
  reset: [
    "Reset your StreakBar password",
    "Use the link below within 30 minutes to choose a new password. If you did not request this, you can ignore this email.",
  ],
  changed: [
    "Your StreakBar password was changed",
    "Your password has been updated and your previous sessions have ended. If you did not make this change, request a password reset immediately.",
  ],
};

function resetLink(portal, token) {
  const origin =
    portal === "admin"
      ? process.env.ADMIN_PORTAL_URL
      : portal === "gym"
        ? process.env.GYM_PORTAL_URL
        : process.env.USER_PORTAL_URL;
  const url = new URL(
    "/reset-password",
    origin ||
      (process.env.NODE_ENV !== "production"
        ? "http://localhost:" + { users: 3000, gym: 3001, admin: 3002 }[portal]
        : undefined),
  );
  if (process.env.NODE_ENV === "production" && url.protocol !== "https:")
    throw Error("Portal URLs require HTTPS.");
  url.hash = token;
  return url.href;
}

async function sendNotice(email, kind, portal, link) {
  try {
    const env = process.env;
    if (!env.SMTP_HOST || !env.SMTP_FROM)
      throw Error("SMTP configuration missing");
    const secure = env.SMTP_SECURE === "true";
    const transport = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: Number(env.SMTP_PORT || (secure ? 465 : 587)),
      secure,
      requireTLS:
        !secure && (env.NODE_ENV === "production" || Boolean(env.SMTP_USER)),
      auth: env.SMTP_USER
        ? { user: env.SMTP_USER, pass: env.SMTP_PASS }
        : undefined,
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 10000,
      disableFileAccess: true,
      disableUrlAccess: true,
    });
    const [subject, message] = messages[kind];
    const label = {
      users: "User Portal",
      gym: "Gym Portal",
      admin: "Admin Portal",
    }[portal];
    const body = label + " ? " + message;
    const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head>
      <body style="margin:0;background:#f5f5f0;color:#18251d;font:16px/1.55 Arial,sans-serif">
      <main style="max-width:520px;margin:24px auto;padding:24px;background:white">
      <strong style="background:#172a20;color:#d8fc67;padding:8px 14px">StreakBar</strong>
      <h1 style="font-size:24px">${subject}</h1><p>${body}</p>
      ${link ? `<p><a style="display:inline-block;background:#172a20;color:white;padding:12px 18px" href="${link}">Reset password</a></p>` : ""}
      </main></body></html>`;
    await transport.sendMail({
      from: env.SMTP_FROM,
      to: { name: "", address: email },
      subject,
      html,
      text: body + (link ? "\n\n" + link : ""),
    });
    return true;
  } catch {
    console.error("StreakBar transactional email delivery failed (%s).", kind);
    return false;
  }
}
module.exports = { resetLink, sendNotice };

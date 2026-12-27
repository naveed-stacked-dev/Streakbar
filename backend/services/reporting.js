const { GymAccount } = require("../models");
const { Gym, Visit } = require("../models");
const { fail, wrap } = require("../middleware/auth");
const { records, event } = require("../controllers/membership");
const { z, date, str } = require("../validation");
const { localDate, offset } = require("./time");
const permissions = [
  "roster",
  "analytics",
  "enroll",
  "plans",
  "staff",
  "export",
];
const defaults = {
  owner: permissions,
  receptionist: ["roster", "analytics", "enroll"],
  trainer: [],
};
function rights(g, user) {
  const role = g.staff.find((s) => s.user === user)?.role;
  return Object.hasOwn(defaults, role)
    ? defaults[role]
    : g.roles.find((r) => r.id === role)?.permissions || [];
}
function permit(key) {
  return wrap(async (req, res, next) => {
    const g = await Gym.findById(req.params.g);
    if (!g || !rights(g, req.user.id).includes(key))
      fail(403, "Permission required: " + key);
    req.gym = g;
    next();
  });
}
function managers(router, prefix, guard) {
  router.get(
    prefix + "/roles",
    guard,
    wrap(async (req, res) =>
      res.json({
        roles: req.gym.roles,
        staff: req.gym.staff,
        accounts: await GymAccount.find({
          _id: { $in: req.gym.staff.map((s) => s.user) },
        }, "name email"),
      }),
    ),
  );
  router.put(
    prefix + "/roles/:roleId",
    guard,
    wrap(async (req, res) => {
      const id = z.string().uuid().parse(req.params.roleId),
        b = z
          .object({
            name: str,
            permissions: z.array(z.enum(permissions)).max(6),
          })
          .parse(req.body);
      const r = { id, ...b };
      const updated = await Gym.updateOne(
        { _id: req.gym.id, "roles.id": id },
        {
          $set: { "roles.$": r },
          $push: { audit: event(req.user.id, "Updated role " + r.name) },
        },
      );
      if (!updated.matchedCount)
        await Gym.updateOne(
          { _id: req.gym.id, "roles.id": { $ne: id } },
          {
            $push: {
              roles: r,
              audit: event(req.user.id, "Created role " + r.name),
            },
          },
        );
      res.json({ ok: true });
    }),
  );
  router.put(
    prefix + "/staff-role",
    guard,
    wrap(async (req, res) => {
      const { role, user } = z.object({ role: str, user: str }).parse(req.body);
      if (!req.gym.roles.some((r) => r.id === role) && role !== "receptionist")
        fail(400, "Choose a gym role.");
      const r = await Gym.updateOne(
        {
          _id: req.gym.id,
          staff: { $elemMatch: { user, role: { $nin: ["owner", "trainer"] } } },
        },
        {
          $set: { "staff.$.role": role },
          $push: {
            audit: event(req.user.id, "Assigned " + role + " to " + user),
          },
        },
      );
      if (!r.modifiedCount) fail(409, "Choose an eligible staff member.");
      await require("./notices").notify(
        user,
        req.gym.id,
        "gym",
        require("crypto").randomUUID(),
        "Staff role updated",
        req.gym.name,
        "Reports",
        "role",
      );
      res.json({ ok: true });
    }),
  );
}
async function report(g, query, analytics) {
  const today = localDate(new Date(), g.zone),
    start = date.parse(query.start || offset(today, -30)),
    end = date.parse(query.end || today);
  if (start > end) fail(400, "Invalid date range.");
  const links = await records({ gym: g.id }),
    all = links
      .flatMap((l) =>
        l.periods.map((p, i) => ({
          ...p,
          member: l.gymMemberId,
          name: l.name,
          renewal: l.periods.slice(0, i).some((x) => x.state === "accepted"),
        })),
      )
      .filter((p) => !query.plan || p.planId === query.plan);
  const periods = all.filter((p) => p.start <= end && p.end >= start);
  const result = {
    start,
    end,
    plans: g.offers
      .filter((p) => !query.plan || p.id === query.plan)
      .map((p) => ({
        id: p.id,
        name: p.name,
        price: p.price,
        currency: p.currency,
        duration: p.duration,
        unit: p.unit,
        status: p.archived ? "archived" : "active",
      })),
    roster: links
      .filter(
        (l) => !query.plan || l.periods.some((p) => p.planId === query.plan),
      )
      .map((l) => ({ name: l.name, member: l.gymMemberId })),
    memberships: periods.map((p) => ({
      member: p.member,
      name: p.fullName || p.name,
      phone: p.phone,
      plan: p.plan,
      start: p.start,
      end: p.end,
      status: p.status,
      price: p.price,
      currency: p.currency,
    })),
  };
  if (analytics) {
    result.attendance = (
      await Visit.find({
        kind: "gym",
        place: g.id,
        date: { $gte: start, $lte: end },
      }).lean()
    )
      .filter(
        (v) =>
          !query.plan ||
          links.some(
            (l) =>
              l.user === v.user &&
              l.periods.some(
                (p) =>
                  p.planId === query.plan &&
                  p.state === "accepted" &&
                  p.start <= v.date &&
                  p.end >= v.date,
              ),
          ),
      )
      .map((v) => ({
        date: v.date,
        member: links.find((l) => l.user === v.user)?.name,
      }));
    result.dailyVisits = Object.entries(
      result.attendance.reduce(
        (counts, v) => ((counts[v.date] = (counts[v.date] || 0) + 1), counts),
        {},
      ),
    ).map(([date, visits]) => ({ date, visits }));
    const groups = new Map();
    for (const p of periods.filter((p) => p.state === "accepted")) {
      const key = JSON.stringify([p.planId || p.plan, p.currency]);
      const a = groups.get(key) || {
        plan: p.plan,
        currency: p.currency || "Unpriced",
        enrollments: 0,
        renewals: 0,
        active: 0,
        expired: 0,
        upcomingExpiries: 0,
        configuredAmount: 0,
      };
      if (p.start >= start) {
        a[p.renewal ? "renewals" : "enrollments"]++;
        a.configuredAmount += p.price || 0;
      }
      if (p.start <= end && p.end >= end) {
        a.active++;
        if (p.end <= offset(end, 30)) a.upcomingExpiries++;
      }
      if (p.end < end) a.expired++;
      groups.set(key, a);
    }
    result.analytics = [...groups.values()];
  }
  return result;
}
async function workbook(res, name, sheets) {
  const Excel = require("exceljs"),
    book = new Excel.Workbook();
  for (const [title, rows] of Object.entries(sheets)) {
    const sheet = book.addWorksheet(title);
    const keys = [...new Set(rows.flatMap(Object.keys))];
    sheet.columns = keys.map((k) => ({ header: k, key: k, width: 22 }));
    for (const row of rows) {
      const cells = {};
      for (const k of keys) {
        const v = row[k];
        if (
          ["date", "start", "end"].includes(k) &&
          typeof v === "string" &&
          /^\d{4}-\d{2}-\d{2}$/.test(v)
        ) {
          cells[k] = new Date(v + "T00:00:00Z");
          continue;
        }
        cells[k] = typeof v === "number" ? v : v == null ? "" : String(v);
      }
      sheet.addRow(cells);
    }
    for (const k of ["price", "configuredAmount"])
      if (keys.includes(k)) sheet.getColumn(k).numFmt = "#,##0.00";
    for (const k of ["date", "start", "end"])
      if (keys.includes(k)) sheet.getColumn(k).numFmt = "yyyy-mm-dd";
    sheet.getRow(1).font = { bold: true };
  }
  res.attachment(name + ".xlsx");
  res.send(Buffer.from(await book.xlsx.writeBuffer()));
}
module.exports = { permit, rights, managers, report, workbook };

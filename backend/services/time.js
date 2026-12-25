function localDate(at, zone) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
}
function offset(day, n) {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function status(p, today) {
  return p.state !== "accepted"
    ? p.state
    : today < p.start
      ? "upcoming"
      : today > p.end
        ? "expired"
        : "active";
}
function streak(visits, zone, now = new Date()) {
  const dates = [...new Set(visits.map((v) => localDate(v.at, zone)))].sort();
  let best = 0,
    run = 0,
    last;
  for (const date of dates) {
    run = last && offset(last, 1) === date ? run + 1 : 1;
    best = Math.max(best, run);
    last = date;
  }
  const today = localDate(now, zone);
  return {
    current: last === today || last === offset(today, -1) ? run : 0,
    best,
  };
}
module.exports = { localDate, offset, status, streak };

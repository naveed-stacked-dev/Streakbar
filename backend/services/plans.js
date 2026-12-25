const { offset } = require("./time");
function expiry(start, count, unit) {
  if (unit === "days" || unit === "weeks")
    return offset(start, count * (unit === "weeks" ? 7 : 1) - 1);
  const d = new Date(start + "T12:00:00Z"),
    day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + count);
  const last = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
  ).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  const anniversary = d.toISOString().slice(0, 10);
  return day > last ? anniversary : offset(anniversary, -1);
}
module.exports = { expiry };

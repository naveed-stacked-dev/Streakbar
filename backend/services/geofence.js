const { z } = require("../validation");
const { fail } = require("../middleware/auth");
const coordinates = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});
function verifyPosition(pin, reported, now = Date.now()) {
  if (!coordinates.safeParse(pin).success)
    fail(409, "Reception must confirm this gym's map pin before check-in.");
  const fix = coordinates
    .extend({
      accuracy: z.number().nonnegative().max(100),
      timestamp: z.number().int(),
    })
    .safeParse(reported);
  if (!fix.success)
    fail(
      400,
      "Allow precise location and retry with accuracy within 100 metres.",
    );
  const age = now - fix.data.timestamp;
  if (age < 0 || age > 60000)
    fail(400, "Location expired. Scan again for a fresh location.");
  const rad = (n) => (n * Math.PI) / 180;
  const a =
    Math.sin(rad(pin.latitude - fix.data.latitude) / 2) ** 2 +
    Math.cos(rad(pin.latitude)) *
      Math.cos(rad(fix.data.latitude)) *
      Math.sin(rad(pin.longitude - fix.data.longitude) / 2) ** 2;
  if (6371008.8 * 2 * Math.asin(Math.sqrt(Math.min(1, a))) > 1000 + 1e-9)
    fail(403, "Move within 1 km of this location and scan again.");
}
module.exports = { verifyPosition };

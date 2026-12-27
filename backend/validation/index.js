const { z } = require("zod");
const str = z.string().trim().min(1).max(160);
const date = z
  .string()
  .regex(/^\d{4}-\d\d-\d\d$/)
  .refine((x) => {
    const d = new Date(x + "T12:00:00Z");
    return Number.isFinite(+d) && d.toISOString().slice(0, 10) === x;
  }, "Invalid calendar date");
const zone = str.refine((x) => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: x });
    return true;
  } catch {
    return false;
  }
}, "Unknown timezone");
const email = z
  .string()
  .trim()
  .email()
  .max(254)
  .transform((x) => x.toLowerCase());
const password = z
  .string()
  .min(10)
  .max(72)
  .refine((x) => Buffer.byteLength(x) <= 72);
const item = z.object({
  id: z.string().uuid().optional(),
  name: str,
  sets: z.number().int().min(1).max(100).optional(),
  reps: z.number().int().min(1).max(1000).optional(),
  minutes: z.number().int().min(1).max(1440).optional(),
});
const profile = z.object({
  bio: z.string().max(2000).optional(),
  pin: z
    .object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
    })
    .optional(),
  name: str,
  city: str,
  locality: str,
  address: str,
  hours: str,
  contact: str,
  amenities: z.array(str).max(30),
  plans: z.array(str).min(1).max(30),
  zone,
});
module.exports = { z, str, date, zone, email, password, item, profile };

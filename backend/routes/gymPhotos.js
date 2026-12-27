const router = require("express").Router();
const { randomUUID } = require("node:crypto");
const {
  S3Client,
  PutObjectCommand,
  HeadObjectCommand,
} = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");
const { Gym, GymPhotoUpload } = require("../models");
const { fail, limit, wrap } = require("../middleware/auth");
const { z } = require("../validation");
const { event } = require("../controllers/membership");

const MAX_BYTES = 10 * 1024 * 1024;
const MAX_AMBIENCE = 20;
const URL_LIFETIME = 300;
const extensions = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const singleSlots = { logo: "logoUrl", banner: "bannerUrl" };
let s3;
function storage() {
  const bucket = process.env.S3_BUCKET;
  const cdn = process.env.CLOUDFRONT_URL?.replace(/\/+$/, "");
  if (!bucket || !cdn) fail(503, "Gym image storage is not configured.");
  s3 ??= new S3Client({
    region: process.env.AWS_REGION,
    requestChecksumCalculation: "WHEN_REQUIRED",
  });
  return { client: s3, bucket, cdn };
}

router.post(
  "/",
  limit("gym-photo-upload", 60, 60),
  wrap(async (req, res) => {
    const { slot, mimeType, sizeBytes } = z
      .object({
        slot: z.enum(["logo", "banner", "ambience"]),
        mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
        sizeBytes: z
          .number()
          .int()
          .positive()
          .max(MAX_BYTES, "Use an image up to 10 MB."),
      })
      .parse(req.body);
    const field = singleSlots[slot];
    if (slot === "ambience" && req.gym.ambiencePhotos.length >= MAX_AMBIENCE)
      fail(409, "Remove an ambience photo before adding another.");
    const { client, bucket } = storage();
    const key = `gyms/${req.gym.id}/${slot}/${randomUUID()}.${extensions[mimeType]}`;
    const headers = { "Content-Type": mimeType, "If-None-Match": "*" };
    const url = await getSignedUrl(
      client,
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        ContentType: mimeType,
        ContentLength: sizeBytes,
        IfNoneMatch: "*",
      }),
      {
        expiresIn: URL_LIFETIME,
        signableHeaders: new Set([
          "content-type",
          "content-length",
          "if-none-match",
        ]),
      },
    );
    const ticket = await GymPhotoUpload.create({
      gym: req.gym.id,
      owner: req.user.id,
      slot,
      key,
      mimeType,
      sizeBytes,
      previousUrl: field ? req.gym[field] : undefined,
      expires: new Date(Date.now() + 15 * 60 * 1000),
    });
    res.json({ uploadId: ticket.id, url, headers });
  }),
);

router.post(
  "/confirm",
  limit("gym-photo-confirm", 80, 60),
  wrap(async (req, res) => {
    const uploadId = z.string().uuid().parse(req.body.uploadId);
    const ticket = await GymPhotoUpload.findOne({
      _id: uploadId,
      gym: req.gym.id,
      owner: req.user.id,
      expires: { $gt: new Date() },
    });
    if (!ticket)
      fail(404, "Upload unavailable or expired. Choose the image again.");
    if (ticket.completedUrl) return res.json({ url: ticket.completedUrl });

    const { client, bucket, cdn } = storage();
    const head = await client
      .send(
        new HeadObjectCommand({
          Bucket: bucket,
          Key: ticket.key,
        }),
      )
      .catch((e) => {
        if (e.$metadata?.httpStatusCode === 404)
          fail(409, "The image has not reached storage. Upload it again.");
        fail(503, "Could not verify the image in storage.");
      });
    if (
      head.ContentType !== ticket.mimeType ||
      head.ContentLength !== ticket.sizeBytes
    )
      fail(400, "The uploaded image does not match the selected file.");

    const url = cdn + "/" + ticket.key;
    const field = singleSlots[ticket.slot];
    const query = {
      _id: req.gym.id,
      staff: { $elemMatch: { user: req.user.id, role: "owner" } },
    };
    const update = {
      $push: {
        audit: event(req.user.id, "Published gym " + ticket.slot + " image"),
      },
    };
    if (field) {
      query[field] = ticket.previousUrl ?? null;
      update.$set = { [field]: url };
    } else {
      query.ambiencePhotos = { $ne: url };
      query[`ambiencePhotos.${MAX_AMBIENCE - 1}`] = { $exists: false };
      update.$addToSet = { ambiencePhotos: url };
    }
    const saved = await Gym.updateOne(query, update);
    if (
      !saved.modifiedCount &&
      !(await Gym.exists({
        _id: req.gym.id,
        staff: query.staff,
        [field || "ambiencePhotos"]: url,
      }))
    )
      fail(
        409,
        field
          ? "This image was changed in another session. Upload again to replace it."
          : "The ambience gallery is full.",
      );
    await GymPhotoUpload.updateOne(
      { _id: uploadId },
      { $set: { completedUrl: url } },
    );
    res.json({ url });
  }),
);

router.delete(
  "/ambience",
  wrap(async (req, res) => {
    const url = z.string().url().parse(req.body.url);
    const removed = await Gym.updateOne(
      {
        _id: req.gym.id,
        ambiencePhotos: url,
        staff: { $elemMatch: { user: req.user.id, role: "owner" } },
      },
      {
        $pull: { ambiencePhotos: url },
        $push: { audit: event(req.user.id, "Removed an ambience photo") },
      },
    );
    if (!removed.modifiedCount) fail(404, "Ambience photo unavailable.");
    res.json({ ok: true });
  }),
);

router.delete(
  "/:slot",
  wrap(async (req, res) => {
    const slot = z.enum(["logo", "banner"]).parse(req.params.slot);
    const field = singleSlots[slot];
    const url = z.string().min(1).parse(req.body?.url);
    const removed = await Gym.updateOne(
      {
        _id: req.gym.id,
        staff: { $elemMatch: { user: req.user.id, role: "owner" } },
        [field]: url,
      },
      {
        $unset: { [field]: 1 },
        $push: { audit: event(req.user.id, "Removed gym " + slot + " image") },
      },
    );
    if (!removed.modifiedCount)
      fail(409, "The image changed. Refresh the page and try again.");
    res.json({ ok: true });
  }),
);

module.exports = router;

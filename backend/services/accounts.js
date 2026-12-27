const {
  AccountKey,
  MemberAccount,
  GymAccount,
  AdminAccount,
} = require("../models");

const models = { member: MemberAccount, gym: GymAccount, admin: AdminAccount };

// MongoDB standalone has no multi-document transactions. Persist a recoverable
// signup intent under the global unique keys before publishing the account.
async function finish(key) {
  const Model = models[key.kind];
  if (key.pending) {
    await Model.collection.updateOne(
      { _id: key._id, email: key.email },
      { $setOnInsert: key.pending },
      { upsert: true },
    );
    await AccountKey.updateOne({ _id: key._id }, { $unset: { pending: 1 } });
  }
  return Model;
}

async function create(data, kind = "member") {
  const Model = models[kind];
  const { googleUid, admin, ...fields } = data;
  const now = new Date();
  const doc = new Model({
    ...fields,
    createdAt: fields.createdAt || now,
    updatedAt: fields.updatedAt || now,
  });
  await doc.validate();
  const key = await AccountKey.create({
    _id: doc.id,
    kind,
    email: doc.email,
    memberId: doc.memberId,
    googleUid,
    pending: doc.toObject(),
  });
  await finish(key);
  return Model.hydrate(doc.toObject());
}

async function lookup(filter, select, conditions = {}) {
  const key = await AccountKey.findOne(filter).select("+pending");
  if (!key) return null;
  const Model = await finish(key);
  return Model.findOne({ _id: key.id, ...conditions }).select(select || "");
}

async function list(filter, select) {
  const groups = await Promise.all(
    Object.values(models).map((Model) => Model.find(filter, select)),
  );
  return groups.flat();
}

async function resetAccount(filter) {
  const matches = await Promise.all(
    Object.values(models).map((Model) => Model.findOne(filter).select("_id")),
  );
  return matches.find(Boolean);
}

module.exports = { create, lookup, list, resetAccount, finish, models };

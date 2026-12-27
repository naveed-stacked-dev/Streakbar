const mongoose = require("mongoose");

module.exports = async function connect(uri) {
  // Check before Mongoose builds unique account indexes on old business data.
  await mongoose.connect(uri, { autoCreate: false, autoIndex: false });
  const db = mongoose.connection.db;
  const names = await db.listCollections({}, { nameOnly: true }).toArray();
  if (
    !(await db
      .collection("migrations")
      .findOne({ _id: "independent-portals-v2" })) &&
    names.some(({ name }) =>
      [
        "accountkeys",
        "memberaccounts",
        "gymaccounts",
        "adminaccounts",
        "users",
        "gyms",
        "legacy_users",
      ].includes(name),
    )
  ) {
    throw Error(
      "Stop legacy writers and run npm run migrate:accounts before starting the API.",
    );
  }
  await Promise.all(
    Object.values(require("../models")).map((Model) => Model.createIndexes()),
  );
  await db
    .collection("migrations")
    .updateOne(
      { _id: "independent-portals-v2" },
      { $setOnInsert: { completedAt: new Date() } },
      { upsert: true },
    );
};

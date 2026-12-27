const mongoose = require("mongoose");
const { randomUUID } = require("node:crypto");
const { SMTPServer } = require("smtp-server");
const { simpleParser } = require("mailparser");
const { setTimeout: delay } = require("node:timers/promises");

async function authFixture() {
  const dbName = "streakbar_auth_test_" + randomUUID().replaceAll("-", "");
  const messages = [];
  const inbox = new SMTPServer({
    disabledCommands: ["AUTH", "STARTTLS"],
    authOptional: true,
    onData(stream, session, callback) {
      simpleParser(stream).then((message) => {
        if (inbox.rejectMail) return callback(Error("Test inbox unavailable"));
        messages.push(message);
        callback();
      }, callback);
    },
  });
  await new Promise((resolve) => inbox.listen(0, "127.0.0.1", resolve));
  Object.assign(process.env, {
    NODE_ENV: "test",
    REDIS_URL: "",
    JWT_SECRET: randomUUID() + randomUUID(),
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: String(inbox.server.address().port),
    SMTP_FROM: "StreakBar <accounts@example.test>",
    SMTP_USER: "",
    SMTP_PASS: "",
    SMTP_SECURE: "false",
  });
  const app = require("../app");
  const models = require("../models");
  await mongoose.connect(
    process.env.AUTH_TEST_MONGO_URI || "mongodb://127.0.0.1:27017",
    { dbName },
  );
  await Promise.all(Object.values(models).map((m) => m.init()));
  return {
    app,
    inbox,
    messages,
    ...models,
    async message(email, subject, start = 0) {
      for (let i = 0; i < 100; i++) {
        const found = messages
          .slice(start)
          .find(
            (m) => m.to.value[0].address === email && m.subject === subject,
          );
        if (found) return found;
        await delay(50);
      }
      throw Error("Missing test email: " + subject);
    },
    async close() {
      await new Promise((resolve) => inbox.close(resolve));
      if (mongoose.connection.name === dbName)
        await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    },
  };
}
module.exports = { authFixture };

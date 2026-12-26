const fs = require("node:fs"),
  path = require("node:path");
const target = process.cwd();
if (!["users", "gym", "admin"].includes(path.basename(target)))
  throw Error("Run in a web app directory");
fs.cpSync(path.join(__dirname, "../shared"), path.join(target, "app/shared"), {
  recursive: true,
});
if (path.basename(target) === "users")
  fs.copyFileSync(
    path.join(__dirname, "../gym/app/Pin.tsx"),
    path.join(target, "app/SharedPin.tsx"),
  );
if (path.basename(target) !== "users")
  fs.cpSync(
    path.join(__dirname, "../users/public/photos"),
    path.join(target, "public/photos"),
    { recursive: true },
  );

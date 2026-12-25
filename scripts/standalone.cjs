const fs = require("node:fs"),
  path = require("node:path");
const output = path.resolve(".next/standalone");
if (process.argv[2] === "start") {
  const ports = { users: "3000", gym: "3001", admin: "3002" };
  process.env.PORT = process.env.PORT || ports[path.basename(process.cwd())];
  require(path.join(output, "server.js"));
} else {
  fs.cpSync("public", path.join(output, "public"), { recursive: true });
  fs.cpSync(".next/static", path.join(output, ".next/static"), {
    recursive: true,
  });
}

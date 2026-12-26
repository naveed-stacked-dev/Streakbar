const fs = require("node:fs"),
  path = require("node:path");
const output = path.resolve(".next/standalone");
if (process.argv[2] === "start") {
  process.env.PORT = process.env.PORT || "3002";
  require(path.join(output, "server.js"));
} else {
  fs.cpSync("public", path.join(output, "public"), { recursive: true });
  fs.cpSync(".next/static", path.join(output, ".next/static"), {
    recursive: true,
  });
}

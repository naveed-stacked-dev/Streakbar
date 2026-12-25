const { spawn } = require("node:child_process");
const path = require("node:path");
const mode = process.argv[2];
const apps =
  mode === "build"
    ? ["users", "gym", "admin"]
    : ["backend", "users", "gym", "admin"];
const children = new Set();
function launch(app) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [process.env.npm_execpath, ...(mode === "ci" ? ["ci"] : ["run", mode])],
      { cwd: path.resolve(__dirname, "..", app), stdio: "inherit" },
    );
    children.add(child);
    child.on("error", reject);
    child.on("exit", (code) => {
      children.delete(child);
      code === 0 ? resolve() : reject(Error(app + " exited with " + code));
    });
  });
}
function stop() {
  for (const child of children) child.kill();
}
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
async function main() {
  if (mode === "dev") await Promise.all(apps.map(launch));
  else for (const app of apps) await launch(app);
}
main().catch((e) => {
  console.error(e.message);
  stop();
  process.exitCode = 1;
});

if (process.env.VERCEL_ENV !== "production") {
  console.log("Skipping production-only data migrations outside Vercel production.");
  process.exit(0);
}

const { spawnSync } = await import("node:child_process");
const result = spawnSync(process.execPath, ["scripts/submit-dec-7-roxanne-brazil-fresh-five.mjs", "--apply"], {
  env: process.env,
  stdio: "inherit",
});
if (result.error) throw result.error;
process.exit(result.status ?? 1);

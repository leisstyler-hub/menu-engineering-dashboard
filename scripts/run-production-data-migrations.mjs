if (process.env.VERCEL_ENV !== "production") {
  console.log("Skipping production-only data migrations outside Vercel production.");
  process.exit(0);
}

console.log("No pending production data migrations. The guarded Nessie Dec. 7 migration is complete and retired from builds.");

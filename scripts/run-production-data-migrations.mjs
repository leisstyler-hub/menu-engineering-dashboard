// Operational data migrations must never run automatically on deploy.
// Historical one-off scripts are retained separately for audit.
console.log("Skipping production-only data migrations; no automatic migrations are registered.");

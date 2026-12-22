# Deployment Notes

## Current private-build requirement - December 21, 2026

Install the frozen lockfile into real local `node_modules`, not a junction to another checkout. After the production build, run `npm run prepare:private-prebuilt` before upload. Windows pnpm traces can contain package files under `.pnpm` without usable root aliases; the preparation copies only traced packages into physical aliases and rejects conflicting content. Its isolated artifact gate exercises XLSX parsing, PDF text extraction and all four Menu Intelligence handlers without ancestor resolution. Verify the staged Linux collector as well.

The complete app requires a verified private source overlay excluded from public Git. Automatic Git deployments from main are disabled in vercel.json so source synchronization cannot replace the live app with an incomplete build. Follow RELEASE_RUNBOOK.md and AI_HANDOFF.md: publish shareable source, restore/verify private dependencies, build and inspect production output, stage with `vercel deploy --prebuilt --prod --skip-domain`, verify, then promote and check canonical production. Keep private files and environment credentials out of Git. The Git-only commands below are historical mechanics, not the current release path.

On this Windows machine, Vercel CLI 65.16.0 native builder installation failed on symlink permissions; the same version's JavaScript entry point in `@vercel/cli-support/dist/vc.js` built successfully. Use an authenticated CLI able to write its normal credential store. Sensitive environment placeholders downloaded by `vercel pull` are not real values: do not bake them into client output. Verify public configuration and preserve hosted runtime secrets.

This repo is deployed to Vercel through GitHub. The fastest reliable path in the
current Windows/Codex workspace is to push to GitHub with the repo-local publish
script and let the Vercel Git integration build production.

## Preferred Command

From the repo root:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/publish-live.ps1 -CommitMessage "Describe the change"
```

Or through npm:

```powershell
pnpm run publish:live -- -CommitMessage "Describe the change"
```

The script:

- Reads the visible app version from `src/shared/appConfig.js`.
- Uses the portable GitHub CLI token without printing it.
- Commits dirty work only when a commit message is provided.
- Runs `pnpm run verify` by default.
- Fetches `origin/main` through tokenized HTTPS using the portable Git executable
  and OpenSSL.
- Refuses to publish if local work is behind GitHub unless `-AllowBehind` is
  explicitly provided.
- Pushes `HEAD` to `main`.
- Updates local `origin/main` to the pushed commit immediately after a
  successful push, so the shell does not look stale while Vercel is building.
- Polls the live app for the current version stamp so Vercel deployment status is
  obvious.

## Fast Preflight

Before a quick publish, run the small source/credential check:

```powershell
pnpm run release:preflight
```

The preflight is intentionally light. It checks the handoff/release files, reads
the visible version stamp, and runs the GitHub HTTPS repair/sync path. It does
not run the full app verification suite. Use it when you want confidence that
GitHub auth/source sync is healthy without adding several minutes to a small
release.

## Fast Docs-Only Publish

For documentation or handoff-only changes where the app bundle should not change:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/publish-live.ps1 `
  -CommitMessage "Update deployment notes" `
  -SkipVerify `
  -SkipVercelWait
```

Do not use `-SkipVerify` for app behavior, data integrity, storage, or UI changes.

## Why This Exists

Normal `git push` has been unreliable in this Windows workspace because the shell
can hit missing or locked Git credentials. GitHub API writes have also been slow
or blocked in prior sessions. The proven stable path is:

1. Get a token from the GitHub CLI.
2. Use the portable Git executable.
3. Force `http.sslBackend=openssl`.
4. Disable credential helper prompts.
5. Push to a tokenized GitHub HTTPS URL.

The script codifies that path so future Codex sessions and collaborators do not
need to rediscover it.

## Repair GitHub HTTPS

If the shell reports `SEC_E_NO_CREDENTIALS`, `git-remote-https` is missing, or
`git status` looks stale after a publish, run:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/repair-git-https.ps1
```

Or through npm:

```powershell
pnpm run repair:git
```

The repair check:

- Uses the same portable Git executable as `publish-live.ps1`.
- Forces `http.sslBackend=openssl` for the GitHub operation.
- Uses the GitHub CLI token without printing it.
- Refreshes `origin/main` through the known-good HTTPS path.
- Warns when the bundled Codex runtime Git is missing `git-remote-https.exe`.

This does not change app code or credentials. It only avoids the broken Windows
Schannel/runtime-Git path for this project.

## If It Fails

- If authentication fails, reconnect GitHub or run `gh auth login`.
- If the branch is behind, fetch/rebase or review the GitHub changes before
  using `-AllowBehind`.
- If verification fails, fix the app before publishing.
- If live polling times out, check the Vercel dashboard; the push may still have
  started a deployment.

# Protect The Plate

Status: internal draft, launch disabled, schema unapplied.

## Current Alex-only Smartsheet preview

Opening the arcade briefing does not start an attempt. Enter both your name and unit name, then press Start Challenge to start the hidden server clock. It stops on the first valid submission, before delivery; reopening resumes an active attempt rather than resetting it. Older drafts created just by opening the page are timed from their first explicit start, without changing any previously submitted attempt.

Use sample forms only (3 MiB total). Smartsheet stores the original forms in the isolated preview sheet; the platform does not retain their bytes. Both review and result emails still go only to the approved preview recipient. The review email includes the participant, unit and elapsed time. Speed and Accuracy are manually entered percentages; Overall is their arithmetic mean.

The following sections describe the original draft and future general-launch design, not the current email preview's upload and grading behavior.

## Access model

The public home page contains one `Draft Apps` tile. Draft Apps uses the existing SSMT email/password flow and HttpOnly session cookie. Only registered SSMT identities for Alex, Natasha, Tyler and Chandon can see the internal app directory. Protect The Plate is not listed elsewhere.

Every Protect The Plate API action repeats authorization on the server. With `PROTECT_THE_PLATE_ENABLED = false`, unsigned and ordinary operator requests receive `404`; named Draft Apps reviewers are the explicit internal-preview exception. File uploads use the same boundary and never trust a client-provided operator identity.

## Feature flag

The launch flag is in `config/protectThePlate.js`:

```js
export const PROTECT_THE_PLATE_ENABLED = false;
```

Leave it false until launch is explicitly authorized. Changing it to `true` makes the normal home-page challenge tile available at build time and opens the server boundary to active authenticated SSMT members. A controlled launch requires all of the following in one reviewed release:

1. Confirm the private bucket and default-deny browser access.
2. Confirm SSMT membership and intended operator eligibility.
3. Decide whether to retain shared `app_records` persistence or apply the optional dedicated `supabase/protect-the-plate-schema.sql` candidate.
4. Change the flag to `true` and run full security/browser verification.
5. Replace fictional leaderboard rows only after real scoring permissions and privacy policy are approved.

`PROTECT_THE_PLATE_PREVIEW_ENABLED=true` is an optional server environment override for registered SSMT admins/IT. It does not admit ordinary operators and is not needed by the four named Draft Apps reviewers.

## Backend integration points

- `api/protect-the-plate.js`: bootstrap, start, remove, submit, idempotency and pending result state.
- `api/protect-the-plate-upload.js`: authenticated binary upload, validation, private storage, replacement and cleanup.
- `lib/protectThePlateServer.js`: feature gate, SSMT authorization, ownership, storage and common response protections.
- `lib/protectThePlateGrading.js`: future grading queue/adapter seam and configurable overall score calculation.
- `src/features/protect-the-plate/protectThePlateChallenge.js`: seed challenge and configurable document/scoring model.
- `lib/protectThePlateRecords.js`: current shared Supabase `app_records` persistence adapter.
- `supabase/protect-the-plate-schema.sql`: optional future dedicated tables and inactive challenge seed; not required by the internal preview.

The future grader should update only server-owned submission fields after inspecting private documents. It should validate log type, time period, completeness, consistency, temperature standards and relevant supporting records. Accuracy must clear the configured threshold before speed points can be stored.

## Assumptions and launch gaps

- SSMT remains the platform identity authority for Draft Apps.
- The current 10 MB upload limit and allowed PDF/JPG/JPEG/PNG/XLSX/CSV list are configurable constants.
- Uploaded-file preview is local to the browser before submission; the app never returns a permanent private object URL.
- Retention duration and deletion workflow require an approved platform retention policy before launch.
- Real operator eligibility, leaderboard privacy, challenge retry/season rules and the grading engine require product approval before launch.
- The dedicated database candidate has not been applied. Internal-preview submissions use the existing Supabase backbone instead.


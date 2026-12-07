# Report feed activation candidate

Owner: Chief. Requesting admin: Tyler (Buzz 252dde8ee29254b6fc04cf36d00d96d42b0b5076a2e9049ad09f74304b1c949e). Branch chief/culinary-intelligence-research-20261205, base b5c08b2463c479c732320cc8fef97b697fd334bc. Tyler approved deployment and this prepared report-only activation scope in event42741264c95bbdd312951abc2e4bcdd8d6293da94b68369af93b1c00cf8167e9. Fresh schema-access preflight still returned HTTP401. No migration or activation performed. App release proceeds with an explicitly labeled, date-filtered bundled snapshot.

## Concrete approval scope

Apply `supabase/menu-intelligence-reports.sql`: add only `market_report_runs`, `market_report_releases` and three fixed service-only RPCs. Publish the candidate routes/table and enable `MENU_INTELLIGENCE_REPORTS_ENABLED=true` plus a protected `CRON_SECRET` in Vercel. The hourly trigger checks eligibility; successful collections run once per UTC day, failures retry after backoff. Source is the fixed public [USDA National Shipping Point Trends PDF](https://www.ams.usda.gov/mnreports/fvwtrds.pdf), linked from the [official source index](https://www.ams.usda.gov/market-news/fruit-and-vegetable-shipping-point-market-price-reports). No USDA private API entitlement or paid feed is used. No operational, recipe, SSMT, purchase price or existing BLS snapshot mutation.

Repository GOVERNANCE.md Current policy requires specific approval and recovery safeguards for schema actions. Original BLS/ERS reference-cache approval remains separate and does not cover these report tables. Schema management access must be revalidated; previous December 5 preflight returned HTTP401. Current project environment metadata shows neither report activation nor CRON_SECRET. A service-role credential is not evidence of schema-management access.

## Acceptance and recovery before activation

1. Approval is retained for the exact additive scope above. Restore/revalidate authenticated schema access without exposing credentials.
2. Capture existing schema/function/privilege definitions and prove no collisions with proposed names. Save a recoverable inventory. Stop on unexpected existing definitions.
3. Apply only the reviewed SQL. Verify anon/authenticated cannot read tables or execute RPCs, service role can, and competing claims cannot both succeed. Use only this public-report cache for production acceptance, never operational storage.
4. Publish verified candidate; set server-only secret/flag. Invoke one authorized collection and read back exact hash, publication date, record count and skipped count. Repeat the same release and verify no new release or freshened publication/expiry.
5. Verify public read never performs upstream collection, invalid token is denied, date expiry removes stale current rows, archive retains records, and canonical table works at desktop/phone sizes. Verify Vercel cron execution on its first scheduled run; a manual invocation is not scheduled-run proof.
6. Rollback: set reports flag false, disable report cron, restore prior application deployment. Retain report tables/history; do not drop tables as rollback. No operational data restore is involved.

## Source and coverage limits

Captured December 1, 2026 report hash `3696943fc0f109e1df1d3f0ae5074fb8bdeaa10179558c724adc869d1fd34d83`: 192 accepted regional excerpts, 26 incomplete/unidentified blocks excluded. All final page paragraphs are excluded because they may continue on another page, even if they end in punctuation. Parse failures preserve the last successful release. Dates come from the publication, never the fetch time; expiry is 14 days. Newest region/commodity release supersedes older releases in current view. Entire release history is retained; table exposes up to the latest 12 releases, within a bounded public response.

Up/Down/Steady require one unqualified explicit Prices sentence. Mixed/form-specific language stays Context with exact excerpt. Shipment movement is not price movement. These are regional produce signals, not national forecasts or supplier prices. This does not yet cover meat, dairy or grains. PDF links are mutable latest-publication links: retained text/hash/date provide the captured record, not an archived immutable PDF. Strict validation prevents extra fields or unsafe links passing through the API. No LLM is in the ingestion or source-authority path.

## Local evidence

Full repository verification/build, root suite and browser results are recorded in WORK_LOGS/REPORT_FEED_2026_12_06.md in the Buzz workspace. Isolated PGlite validates storage permissions, concurrency, failure retention and deduplication. Public-source fixtures capture actual PDF layout and report excerpts; browser storage/network fixtures are isolated. Independent integration/source review is code inspection, not production authorization.

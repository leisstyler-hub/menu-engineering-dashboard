# Winter Menu Collection export repair

Tyler authorized the application fix in Buzz event 7e9470fd548a165d8626eaa4c006f98700562cbd1877b3e870e3a3fd7fc580f6 (2026-12-21). Chief owns branch chief/ssmt-winter-export. Base: 1b56c84c134b5202faec9840c8a7d5ca67961966.

## Change

Workbook-only names distinguish independent duplicate groups by item context and conflicting unlinked modifier definitions by MRN, with reserved-name collision handling. Original customer labels, prices, exact exported MRNs, limits, order and relationships remain intact. No saved menu/group consolidation or production workspace writes. The same naming projection supports Centric ID preview; attached names/IDs remain pinned and conflicts stay blocking.

## Verification

- Full npm run verify passed, including application build.
- Full SSMT tests: 190/190 passed.
- Desktop/390px existing Centric ID preview/apply/fixture save/reload/export: 2/2 passed.
- Desktop/390px ordinary Chef role Winter export: 2/2 passed. All APIs intercepted; operational writes forbidden. Initial assertion counted intercepted traffic analytics as operational writes; corrected assertion scopes SSMT/storage, while all real writes remain blocked.
- Independent integration review approved with no blocking findings. Reviewer independently ran 190 tests and traversed the read-only Winter snapshot: 37 groups, 169 modifier definitions, 37 item/group links and 402 choice/group relationships. Existing MRN whitespace trimming is unchanged.
- Saved snapshot revision e75d24d1bb273cec3a08856bc418f68e434138c8226659b66735cfe885a28e7a. Fingerling potato salad has two saved MRNs, 35069.5 and 44855; both preserved. This does not certify that the duplicate visible choices are intentional.

## Release hold

GitHub main is 1b56c84 / version 2026.12.18.001-receiving-packout-parity. Canonical production currently serves version 2026.12.20.001-grill-pickled-onion-gallons from CLI deployment dpl_y3kHe6DLS8hKxEcqF3TyaxqbAt3v (READY, creator alexanderneuse), asset /assets/index-C8nfpYP_.js. Vercel supplies no gitSource SHA. Its deployment file tree contains prebuilt outputs. Current source for that live change was not found in the inspected local appConfig files or fetched GitHub main. Deploying this checkout could overwrite newer work; no production deployment or main push performed. Need source synchronization before release. Existing live deployment is the rollback target once source alignment is resolved. Actual Centric ingestion remains unverified.

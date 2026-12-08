# USDA report regression fixture

`shipping-report-2026-12-01.pdf` is the public USDA AMS National Shipping Point Trends report dated December 1, 2026, retrieved December 8, 2026 from https://www.ams.usda.gov/mnreports/fvwtrds.pdf.

SHA-256: `3696943fc0f109e1df1d3f0ae5074fb8bdeaa10179558c724adc869d1fd34d83` (541803 bytes).

The isolated worker regression uses this fixture without network or database access. It forces the implicit PDF.js worker path to a missing file, matching the deployed failure, then verifies exact report hash, publication date and accepted row count. The source URL is mutable; this fixture preserves the test's bytes.

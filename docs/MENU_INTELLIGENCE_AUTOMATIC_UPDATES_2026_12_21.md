# Menu Intelligence automatic-update repair

Owner: Chief. Branch: chief/menu-intelligence-auto-updates. Base: c9a42dd71d3739bf6ec37d133111ee3e3c20af73. Tyler request a8b75dc0bc134a77a8a3ad4e796b3183e62a6de42fb39ae73ffab0121330be2a at 2026-12-22 05:33:39 UTC.

Existing USDA report-only activation/refresh approval remains in force (42741264c95bbdd312951abc2e4bcdd8d6293da94b68369af93b1c00cf8167e9). Preserve sources, expiry, classification, report history and all operational records. No new schema or source activation is inferred. Monthly market-trend daily-cache activation is a distinct scope to inspect, not silently enable.

Observed: live report cache last success Dec19 14:15 UTC; scheduled attempts on Dec21/22 fail because pdfjs-dist is absent. Market-trends returns HTTP500 because xlsx is absent. Vercel runtime logs independently show real scheduled requests. Old prebuilt functions contain no node_modules, while local imports falsely pass by resolving the worktree ancestor junction to another checkout. Collector worker import is already present and is not the missing fix.

Plan: install the unchanged lockfile into a real local node_modules directory, rebuild complete private source, and add an artifact gate that copies each affected function outside the repo and prohibits ancestor resolution, native binaries and network. Verify actual XLSX parsing, PDF text extraction and four handlers. Keep packaged production dependencies portable. Independently review the integration risk; full verify/build, exact private overlay audit, staged Linux endpoint/collector acceptance, then promote and check canonical data and report state. Existing atomic due/lease rules remain unchanged; never force eligibility to manufacture cron evidence. Preserve latest W&P source. Rollback is current READY dpl_4TbU5B2FdRoaTvDz2AWcg3WXKqUz, retaining report history (known report-package failure).

Status: investigating/rebuilding, not released. Evidence workspace RESEARCH/MENU_INTELLIGENCE_AUTO_UPDATE_2026_12_21.

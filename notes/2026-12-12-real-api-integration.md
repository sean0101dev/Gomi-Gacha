# Real backend integration — 2026-12-12

## Connection

- Camera and upload submissions use `POST /api/v1/analyze` with multipart `image` and `region_id: JP-131148`.
- The HTTPS frontend uses a same-origin `/api` proxy. `GOMI_API_TARGET` selects the backend origin; the current local preview targets `http://192.168.1.101:8011`, whose OpenAPI document is at `http://192.168.1.101:8011/openapi.json`.
- Only the explicitly labeled sample action and `?mock=…` UI scenarios use client mock fixtures. Real analysis responses do not display the demo notice.
- Backend response mapping converts labels, multilingual fallback text, normalized bounding boxes, confidence, disposal instructions and conditional outcomes. Conditional items display every sorting option without invented probabilities.

## Verified locally

- Backend health: `mock_mode: false`, `llm_provider: nebius`, `data_source: postgres`, `catalog_version: nakano-2026-12-12.1`, 942 catalog items.
- `npm test`: 5 files, 34 tests passed.
- `PLAYWRIGHT_BASE_URL=https://127.0.0.1:5198 PLAYWRIGHT_CHANNEL=chrome npm run test:browser`: 11 regression tests passed; the opt-in live test is skipped without `LIVE_BACKEND=1`.
- `LIVE_BACKEND=1 PLAYWRIGHT_BASE_URL=https://127.0.0.1:5198 PLAYWRIGHT_CHANNEL=chrome npm run test:browser -- tests/browser/live-backend.spec.js`: passed against the real Nebius + PostgreSQL backend. The sample illustration produced four observations; this is not a hard-coded expectation for real photographs.
- `npm run build` and `git diff --check`: passed.
- A desktop Chrome request through the final LAN URL reached `https://192.168.1.165:5198/api/v1/analyze` with HTTP 200, displayed mapped results with no demo notice, and reported no browser errors. The CA-trusted LAN catalog endpoint also returned the live PostgreSQL catalog.

Home and mobile-camera acceptance on a physical device remains a separate manual check; synthetic-camera tests do not replace it.

# Gomi Gacha

A project for a four-person team.

Start feature branches from `develop` and open pull requests back into `develop`. Keep `main` for stable milestones.

## Local camera prototype

```sh
npm ci
npm run dev
```

Open the printed localhost URL on the development machine. For an iPhone, use `npm run dev:https` and follow the certificate, integration, and acceptance instructions in [Camera capture](docs/CAMERA_CAPTURE.md). This slice captures only the central square guide as a size-limited JPEG and freezes it for review; pressing Scan submits it for identification.

Checks: `npm test`, `npm run build`. Desktop camera flow: keep HTTPS running, then `PLAYWRIGHT_CHANNEL=chrome npm run test:browser` (installed Chrome required).

With the preview running, `LIVE_BACKEND=1 PLAYWRIGHT_CHANNEL=chrome npm run test:browser -- tests/browser/live-backend.spec.js` performs a real Nebius + PostgreSQL analysis instead of intercepting the API request. The live test requires the configured team backend to be reachable.

## UI (two pages, EN / 日本語)

`npm run dev`, then open the URL. Camera and uploaded photos call the real backend through the same-origin `/api` proxy; `GOMI_API_TARGET` in `.env.local` overrides the local backend address in `.env.example`. The explicitly labeled **Try with a sample photo** action remains mock-only for UI previews. See [UI data contract](docs/UI_DATA_CONTRACT.md) for field mapping and deployment requirements.

- Copy (EN/JA): `src/i18n/` — no runtime translation
- Pages: `src/pages/CapturePage.jsx`, `src/pages/ResultsPage.jsx`
- Components: `src/components/` (photo boxes, expandable item cards, language toggle)
- API seam: `src/api/analyze.js`; mock: `src/api/mockResponse.js`

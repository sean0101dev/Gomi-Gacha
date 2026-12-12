# Gomi Gacha

Gomi Gacha helps residents of Nakano City, Tokyo, sort household waste from a phone photo. Take one picture of several items and get a separate result for each, with its disposal category and any preparation steps.

For example, a single scan can explain where to put a PET bottle’s cap and label, how to prepare a drink can, and how to sort a food tray depending on whether it rinses clean. If an item can’t be identified, the app asks for a retake and keeps the other results visible.

Built for Applied AI Hackathon Tokyo, the Phase 1 backend uses Nebius Token Factory to identify items and matches the results against Nakano’s waste catalog and reviewed disposal rules.

- [Backend setup and API](backend/README.md)
- [Phase 1 product requirements](docs/PRD.md)
- [Nakano data sources and photo analysis flow](docs/reference/nakano/README.md)

## Contributing

Start feature branches from `develop` and open pull requests back into `develop`. Keep `main` for stable milestones.

## Local camera prototype

```sh
npm ci
npm run dev
```

Open the printed localhost URL on the development machine. For an iPhone, use `npm run dev:https` and follow the certificate, integration, and acceptance instructions in [Camera capture](docs/CAMERA_CAPTURE.md). This slice captures only the central square guide as a size-limited JPEG and freezes that crop; identification is not connected.

Checks: `npm test`, `npm run build`. Desktop camera flow: keep HTTPS running, then `PLAYWRIGHT_CHANNEL=chrome npm run test:browser` (installed Chrome required).

## UI (two pages, EN / 日本語)

`npm run dev`, then open the URL and tap **Try with a sample photo** to see the full flow with no camera or backend. Results use mock data until `VITE_API_BASE_URL` is set in `.env.local`. See [UI data contract](docs/UI_DATA_CONTRACT.md) for the response format, category codes and how to wire the real endpoint.

- Copy (EN/JA): `src/i18n/` — no runtime translation
- Pages: `src/pages/CapturePage.jsx`, `src/pages/ResultsPage.jsx`
- Components: `src/components/` (photo boxes, expandable item cards, language toggle)
- API seam: `src/api/analyze.js`; mock: `src/api/mockResponse.js`

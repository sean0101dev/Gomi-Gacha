# Gomi Gacha

Gomi Gacha is a mobile web app for sorting household waste in Nakano City, Tokyo. Its goal is to turn one photo of several items into separate results with a disposal category and preparation steps for each item.

For example, the Phase 1 backend explains where to put a PET bottle’s cap and label, how to prepare a drink can, and how to sort a food tray depending on whether it rinses clean. Built for Applied AI Hackathon Tokyo, the backend uses Nebius Token Factory for item recognition and applies Nakano’s catalog and reviewed disposal rules.

## Run the web demo

Use Node.js 24 to install dependencies and start Vite from the repository root.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite and choose **Try with a sample photo** to see the annotated photo and item cards. Switch between English and Japanese from the top bar. The sample always uses mock results with illustrative collection days.

You can also upload a photo or use the camera. The camera captures the square inside the guide as a JPEG and shows a preview with **Retake** and **Scan**. **Scan** submits the preview for analysis. For a phone on your local network, run `npm run dev:https` and follow the [phone camera setup](docs/CAMERA_CAPTURE.md#iphone-15--chrome-local-https).

## Run the backend

The [FastAPI setup guide](backend/README.md) covers the API, mock mode, live recognition with Nebius, and optional PostgreSQL. Test the backend directly through Swagger or a multipart upload.

Camera and uploaded photos call the backend through Vite's same-origin `/api` proxy. Copy `.env.example` to `.env.local` and set `GOMI_API_TARGET` to the backend URL if you need to override the default. The frontend adapter maps the [Phase 1 API response](docs/reference/nakano/phase-one-contract.json) to the [UI data contract](docs/UI_DATA_CONTRACT.md), which also covers deployment.

## Verify locally

```sh
npm test
npm run build
```

See the [camera guide](docs/CAMERA_CAPTURE.md#verification) for browser tests and the [backend guide](backend/README.md#tests) for API tests. With the preview running and the configured team backend reachable, you can also run the live Nebius and PostgreSQL check.

```sh
LIVE_BACKEND=1 PLAYWRIGHT_CHANNEL=chrome npm run test:browser -- tests/browser/live-backend.spec.js
```

## Project references

- [Phase 1 product requirements](docs/PRD.md)
- [Nakano data sources and photo analysis flow](docs/reference/nakano/README.md)

## Contributing

Start feature branches from `develop` and open pull requests back into `develop`. Keep `main` for stable milestones.

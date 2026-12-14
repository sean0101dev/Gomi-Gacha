# Gomi Gacha

Turn a photographed wrapper into a foil collection card. Take a photo or pick one and swipe across the card to catch the light. Adjust the outline if needed, then keep the card in the browser’s album or download a PNG.

## Run locally

Use Node.js 24 from the packaging-cards worktree.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. For camera access from a phone on the same Wi-Fi network, follow the [HTTPS camera guide](docs/CAMERA_CAPTURE.md).

## Test and build

```sh
npm test
npm run build
PLAYWRIGHT_BASE_URL=http://127.0.0.1:5173 PLAYWRIGHT_CHANNEL=chrome npm run test:browser
```

The browser tests use locally installed Chrome with a mobile viewport. Keep the development server running for the browser suite. Serve `dist/` over HTTPS to preview a production deployment. A card is kept when you choose **Add to album**. The same browser profile and origin are required to find it again after refresh.

See the [product requirements](docs/PRD.md), [architecture](ARCH.md) and [benchmark script](scripts/benchmark-packaging.mjs).

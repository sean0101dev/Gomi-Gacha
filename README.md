# Gomi Gacha

A project for a four-person team.

Start feature branches from `develop` and open pull requests back into `develop`. Keep `main` for stable milestones.

## Local camera prototype

```sh
npm ci
npm run dev
```

Open the printed localhost URL on the development machine. For an iPhone, use `npm run dev:https` and follow the certificate, integration, and acceptance instructions in [Camera capture](docs/CAMERA_CAPTURE.md). This slice captures only the central square guide as a size-limited JPEG and freezes that crop; identification is not connected.

Checks: `npm test`, `npm run build`. Desktop camera flow: keep HTTPS running, then `PLAYWRIGHT_CHANNEL=chrome npm run test:browser` (installed Chrome required).

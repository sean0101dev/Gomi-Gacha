# Camera capture implementation · 2026-12-12

- Based on freshly fetched develop `52a1cb6e1ac4ef4299bcd26ee0cb504bfae37df8`; local branch `codex/camera-capture`. Existing local notes and docs preserved. No push, merge, deployment or teammate messages.
- Built neutral English React + JavaScript low-fi page with isolated `src/camera/` component/styles. Live camera → full-frame nonempty JPEG → frozen preview → Scan again. Back camera preferred, no audio. Permission and unavailable-camera recovery, cancellable waiting, cleanup for late streams, backgrounding and unmount.
- Optional `onCapture` hands over `{ blob, width, height, capturedAt }`; `onReset` clears host state, and `renderResults` is the future results boundary. No backend request, mock classification, boxes, stickers or SVG.
- `npm test`: 8 passed. `npm run build`: passed. Desktop Chrome synthetic-camera Playwright flow: 1 passed at a 393×852 viewport (not a real iPhone test). HTTPS page: HTTP 200 with local CA validation; certificate chain verifies. `.certs/` excluded from Git and denied by the dev server.
- HTTPS development service generated a short-lived local certificate and printed `https://192.168.179.20:5173/` for this session. Phone reachability, certificate trust, real camera permission and rear-camera behavior remain unverified. Address can change with network changes.
- [Integration and iPhone steps](../docs/CAMERA_CAPTURE.md). Actual iPhone 15 + Chrome checklist remains pending. Shared engineering handbook under the other developer's home is unavailable; repository AGENTS guidance followed.

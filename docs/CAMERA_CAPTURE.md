# Camera capture slice

> Fixed-square cropping is implemented locally per the [confirmed plan](../notes/2026-12-12-fixed-square-crop-plan.md). Actual iPhone 15 + Chrome acceptance remains pending.

Local feature branch: `codex/camera-capture`, based on develop `52a1cb6` (rechecked 2026-12-12). React + JavaScript + Vite. No recognition endpoint, classification fixtures, object-detection overlays, stickers or SVG are included.

## Run locally

```sh
npm ci
npm run dev
```

Open `http://localhost:5173` on the Mac. A phone's LAN HTTP URL is not a secure camera origin. For iPhone testing use the trusted HTTPS workflow below. Dependencies are pinned in `package-lock.json`; Node 22.12+ or 24 is recommended.

## iPhone 15 + Chrome: local HTTPS

No public tunnel or deployment is required. Both devices must be on the same trusted Wi-Fi; guest/client isolation may prevent access.

1. Run `npm run dev:https`. It generates a seven-day local development CA and server certificate under ignored `.certs/`, then prints the current LAN HTTPS URL. Restart after the Mac's IP changes. If expired, delete `.certs/` and rerun; the new root will need to be installed again.
2. In Finder, open `.certs/` (Go → Go to Folder), and AirDrop **only `root.crt`** to your iPhone. Never share `root.key` or `server.key`. This does not upload your photos.
3. Install the downloaded certificate profile in iPhone Settings → General → VPN & Device Management (or Profile Downloaded). Then Settings → General → About → Certificate Trust Settings → enable full trust for **BinSense local development**. This is a manual device action; the script does not change your system trust settings.
4. Open the printed `https://<Mac LAN IP>:5173/` address in Chrome. It must open without a certificate warning. Tap **Open camera** and allow camera access. If blocked, check Chrome's camera permission in iPhone Settings and the site's permission settings, then tap **Try camera again**.
5. After testing, stop the dev server and remove the BinSense certificate profile from the phone. The server binds to the LAN while running; use it on trusted Wi-Fi only.

Reference: [MDN secure camera contexts](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia), [Apple manual certificate trust](https://support.apple.com/en-us/102390). Do not rely on bypassing a certificate error to make the camera work. If network isolation or phone certificate installation blocks this path, actual phone verification remains pending; an approved HTTPS hosting path would be a separate next step.

## Component and ownership boundaries

- Chambers: `src/camera/CameraCapture.jsx`, `capture.js`, `camera.css`, tests and local HTTPS tooling.
- Suggested Lauren integration surface: `src/main.jsx` and `src/page.css` for surrounding layout. These are proposed file boundaries for review, not a claim that Lauren has agreed to these paths. Component-specific layout changes can be coordinated in `camera.css`.
- All camera selectors are prefixed `camera-capture`; no global styles in the camera directory. The live video uses centered `object-fit: contain`; a fixed square guide selects the captured area. Frozen preview shows the encoded crop in full, with letterboxing as needed.

**Review step (2026-12-12):** the live button is **Take photo**. After a photo is taken the user sees the frozen preview and a split button: **Retake** (left) reopens the live camera, **Scan** (right) confirms. `onScan({ blob, width, height, capturedAt })` fires once, only on Scan. That is where the host sends the photo for recognition, so no AI request happens for photos the user discards. `onCapture` still fires on every Take photo (preview only). `labels` overrides the button/status/badge copy (see `DEFAULT_CAMERA_LABELS`); the app passes EN/JA strings from `src/i18n/strings.js`. Without `onScan`, only Retake is shown (old behavior).

```jsx
<CameraCapture
  onScan={photo => { /* send for recognition here */ }}
  labels={{ takePhoto: 'Take photo', retake: 'Retake', scan: 'Scan' }}
  captureOptions={{ maxEdge: 1024, quality: 0.85 }}
  onCapture={({ blob, width, height, capturedAt }) => {
    // Future backend receives THIS frozen JPEG Blob, never the changing live video.
    // The current prototype does not send a request.
  }}
  onReset={() => {
    // Clear host results and abort any future identification request here.
  }}
  renderResults={photo => <YourResults photo={photo} />}
/>
```

`onCapture` runs once after a nonempty JPEG is encoded and preview is frozen. Width/height are the encoded JPEG dimensions, not native video dimensions; `capturedAt` is ISO time. Default maximum edge is 1024 px and JPEG quality is 0.85. `captureOptions` can override these values. Smaller crops are never upscaled. A backend byte limit remains unagreed; these defaults do not guarantee a particular file size or recognition accuracy. `renderResults` additionally receives the component-owned temporary `url`; it is revoked on reset/unmount, so consumers should retain the Blob rather than this URL. Optional async `onCapture` failures preserve the photo and show a handoff error. A host integrating recognition must ignore stale responses after reset/unmount and handle its own loading/error UI; `onReset` must not throw.

## Behavior

Open camera → permission/frame pending (can cancel) → live with central square guide → Take photo → capturing (button disabled) → frozen preview with Retake | Scan → Retake opens a new live view; Scan hands the photo to `onScan`. Back camera is preferred, audio is never requested. Permission/device errors have retry guidance. Late media requests after cancel/unmount are stopped. Tracks stop after capture, when hidden, and on unmount; return from background requires reopening. The photo remains until reset/unmount, without persistence or upload.

## Verification

```sh
npm test
npm run build
# Keep npm run dev:https running in another terminal:
PLAYWRIGHT_CHANNEL=chrome npm run test:browser
# Or: npx playwright install chromium && npm run test:browser
```

Browser tests use synthetic cameras/patterns on desktop Chrome with a 393×852 viewport and a resized 740×430 viewport; TLS validation is bypassed only in the tests. They verify inside/outside pixel patterns for landscape and portrait sources, output limits, decoded JPEG dimensions, preview/handoff byte equality, stopping the stream, freezing and retaking. It does not prove iPhone permissions, rear-lens selection, OS interruptions, or phone TLS trust.

Real-device checklist (all pending until the user performs it):

- [ ] iPhone 15 Chrome opens trusted HTTPS without a warning; permission allowed.
- [ ] Live rear-camera scene is visible; Scan is unavailable while waiting.
- [ ] The central square stays within the actual video image in portrait/landscape; place multiple whole items inside it and a distinct item outside. Scan includes only the guided area.
- [ ] Rotate/resize before Scan: the guide remains aligned; if layout is mid-transition, retry after the layout-change message.
- [ ] Move an item after Scan: the captured photo stays unchanged.
- [ ] Scan again returns to live view; a changed scene makes a different photo.
- [ ] Deny permission, check readable error, restore permission and retry.
- [ ] Background/return releases the live camera and offers reopening.
- [ ] No classification is shown and no photo/recognition request is sent.

Local automated results are recorded in `notes/2026-12-12-camera-implementation.md`. Real iPhone acceptance has not happened.

## Crop geometry and encoding contract

- `crop.js`: `fixedSquareGuide(source, viewport)` returns a centered display-pixel square at **80% of the shorter visible image edge**. It excludes contain letterboxing; centered cover mapping is also unit-tested. This is a fixed guide, not autofocus or detection. The current UI explicitly uses contain, centered object-position and no mirroring/transforms; do not change those independently of the mapping.
- `ResizeObserver` plus video `resize` events refresh the guide for container/native-frame changes. Scan measures the displayed guide and video at click time. If the visible guide does not match the current layout within 0.5 CSS px, it refreshes the guide and asks for another Scan rather than encoding a stale region.
- `displayRectToSource(guide, source, viewport, fit)` maps the visible guide to native source pixels. `clampRegion` intersects `{ x, y, width, height }` with source bounds. No page scroll offsets are mixed into element-relative coordinates. Fractional native positions are retained for Canvas sampling.
- `captureFrame(video, region, options)` separately clamps, crops, resizes and encodes **once**, using Canvas `drawImage`'s source rectangle and `toBlob('image/jpeg', quality)`. Output dimensions are floored to whole pixels without upscaling; subpixel browser layout may reduce the ideal side by one pixel. The returned dimensions match the encoded canvas. Blank/unsupported JPEG encoding produces an error; it never hands off an empty Blob.
- `URL.createObjectURL(captured.blob)` creates the frozen preview directly from the exact Blob passed to `onCapture`. Reset/unmount revokes it. A future detector can supply one native-pixel rectangle to the same encoder; no detector or multi-box abstraction is implemented.

## Current phone connectivity diagnosis

Rechecked 2026-12-12 during crop implementation: Mac LAN IP `192.168.179.20`, HTTPS listener on all IPv4 interfaces at port 5173, trusted-CA curl to the LAN URL returns 200. macOS application firewall reports disabled; no firewall setting was changed. The server certificate includes the LAN IP and is valid until 2026-12-19 13:03 JST. This confirms the Mac's own access only; there is no proof yet that the iPhone can reach it.

On the phone:

1. Confirm Mac and iPhone are on the same Wi-Fi and enter the full `https://192.168.179.20:5173/` URL.
2. In Settings → Privacy & Security → Local Network, if Chrome appears, enable its access. [Apple local network permissions](https://support.apple.com/en-ie/102229). This is a separate permission from camera access and certificate trust.
3. Compare Safari with Chrome at the same URL. If both fail, check the phone Wi-Fi IPv4 address/netmask and whether the network isolates clients. Test on a shared trusted LAN that allows device-to-device connections if the venue network isolates them; no public tunnel is created.
4. If a certificate warning returns, complete the profile installation/full-trust steps above. If the page opens, allow the camera and run the crop checklist. No real-device checks are marked passed until observed on the phone.

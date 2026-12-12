# App UI and motion polish — 2026-12-12

Scope: upgrade the existing product UI, preserve the camera capture contract and existing capture/upload/results navigation. Local review only; no push, merge, deployment or public tunnel.

## Integration base and ownership

- Fetched remote branches and found Lauren’s `feat/frontend`, commit `64a5c5b` (`initial uiux`). Its `src/camera/`, component tests and crop tests were byte-identical to the previously pushed camera branch `e689ee6`.
- Created `codex/ui-motion-polish` from `origin/develop` (`406120b`) and cherry-picked the frontend snapshot as `cd82610`. The original camera branch remains intact.
- Shared engineering handbook under `/Users/seansean/.codex/engineering-handbook/` is unavailable on this host; used repository guidance.
- Existing untracked personal documents and the independently created backend worktree remain untouched. `src/api/` is frozen at the user’s request, pending a backend integration commit.
- Team: UI implementation `gpt-6.2-astra/high`; read-only motion advice `gpt-6.2-sol/high`; independent visual and interaction acceptance `gpt-6.1-terra/medium`. Main agent owns integration, camera presentation and regression tests. Only the UI agent writes shared CSS during delegation.

## Design decisions

Existing-project UI upgrade using oil-ui-pro. Preserve green branding, logo, system typography, English/Japanese dictionaries and navigation. No replacement framework or dependency.

The baseline 393×852 capture screen devoted most of its height to an empty portrait camera placeholder, placing upload below the fold. The results screen competed for attention with heavy category edges, repeated colored pills, shadows and overlapping photo labels. Use a square host frame, clearer type/spacing hierarchy, a distinct primary camera action and quiet secondary upload action. Results prioritize the photo, item count and sorting instructions. Category numbers connect photo markers and details; selected marker names appear without showing all overlapping labels.

The camera owns its styles and geometry. The host requests a square frame through `--camera-view-ratio`; the standalone component retains a 3:4 default. `idleHint` and `hideResults` are optional presentation props, so the App can provide suitable copy and omit the camera-only placeholder without a page-specific CSS override. Video remains centered `object-fit: contain`; the guide is never transformed or animated. `crop.js`, `capture.js` and their pixel-test assertions are unchanged.

## Motion decisions

Emil’s read-only [find-animation-opportunities skill](https://github.com/emilkowalski/skills/tree/main/skills/find-animation-opportunities) was downloaded to `/private/tmp/gomi-emil-skills/` for this session. Opportunity-finding and source implementation are separate steps.

| Surface | Frequency / purpose | Implementation |
| --- | --- | --- |
| Camera, upload and ordinary buttons | A few times per scan; acknowledge input | 140ms press feedback, scale .98, `cubic-bezier(0.23, 1, 0.32, 1)`; actions run immediately. Hover only on fine pointers. |
| Card headings | A few times per scan; communicate expanded content | Reversible 200ms grid-height and chevron transition. Collapsed details are inert and hidden from assistive technology. |
| Photo marker → card | A few times per scan; stable spatial connection | Settle card layout immediately, focus the associated heading, scroll with sticky-header clearance. Avoid scrolling to intermediate animated layout. |
| Loading → result | Once per scan; indicate state | Short opacity change and a small progress indicator; static skeleton rows. Reduced-motion users get no spatial motion. |

Rejected: moving/scaling the camera or crop guide, scanning beams, staggered detector boxes, card cascades, shimmer, animated confidence values and collection days. These would interfere with reading or geometric alignment. A static focus ring stays visible within clipped cards and photo bounds.

## Evidence

- Baseline screenshots: `/private/tmp/gomi-ui-before/page-capture.png`, `page-results.png` (393×852).
- Motion advice: `/private/tmp/gomi-motion-advisor.md`.
- Final screenshots: `/private/tmp/gomi-ui-astra/page-capture.png`, `page-results.png` (393×852), with no visual or interaction issues found in `/private/tmp/gomi-visual-acceptance.md`. This covers desktop Chrome, not real-device acceptance.
- Fresh verification on 2026-12-12: `npm test` passed 4 files / 28 tests; `npm run build` passed; `PLAYWRIGHT_BASE_URL=http://127.0.0.1:5199 PLAYWRIGHT_CHANNEL=chrome npm run test:browser` passed all 11 browser tests; `git diff --check` passed.
- The browser suite covers synthetic-camera capture, exact JPEG Blob identity and pixel mapping, retake, camera permission recovery, upload recovery, results navigation, sample empty/error states, reduced motion, language switching and narrow/landscape layouts. Existing `src/api/` code was not changed.
- Port 5173 was occupied by different frontend revisions with separate API settings, so the final browser run used an isolated Vite server for this checkout on port 5199. Do not use failures from that unrelated preview as evidence about this branch.

Real iPhone 15 + Chrome camera/network/certificate acceptance remains pending. Desktop synthetic camera checks do not establish real-device acceptance. Backend results remain the teammate’s existing sample/API behavior until the separate backend commit is integrated; no recognition changes were made here.

## Frontend integration update

- Integrated the latest `origin/feat/frontend` camera-preview → Retake / Scan confirmation flow and design-token system without replacing either behavior.
- The combined implementation passed 29 unit tests, 11 Chrome browser tests and a production build. Browser coverage includes the new explicit confirmation flow.

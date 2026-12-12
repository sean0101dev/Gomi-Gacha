# UI ↔ backend data contract

Owner: Design (UI). Code source of truth: `src/api/contract.js` (JSDoc types + `normalizeResponse`).

## Flow

```
CapturePage ──(camera / file / sample)──▶ App.submit({ blob, width, height, source })
App ──▶ analyzeImage(blob, { wardId })  (src/api/analyze.js)
      ├─ no VITE_API_BASE_URL → mock data (src/api/mockResponse.js)
      └─ VITE_API_BASE_URL set → POST {base}/analyze  (multipart: image, ward)
ResultsPage ◀── { status: 'loading' | 'ready' | 'error', data }
```

**App teammate:** to go live, create `.env.local` with `VITE_API_BASE_URL=http://<backend>:<port>` and restart `npm run dev`. If the endpoint or field names differ, change only `analyzeImage` (request) or `normalizeResponse` (response mapping). The components don't need to change.

Preview UI states with a URL param: `?mock=empty`, `?mock=error` (also forces mock data).

## Response (what Backend returns)

```json
{
  "requestId": "abc123",
  "ward": { "id": "nakano", "name": { "en": "Nakano City", "ja": "中野区" } },
  "image": { "width": 1024, "height": 1024 },
  "items": [
    {
      "id": "item-1",
      "category": "pet_bottle",
      "label": { "en": "PET bottle", "ja": "ペットボトル" },
      "confidence": 0.94,
      "bbox": { "x": 0.08, "y": 0.14, "width": 0.22, "height": 0.72 },
      "alternatives": [{ "category": "plastic", "confidence": 0.04 }],
      "noteKeys": ["pet_cap_label", "rinse"],
      "notes": [{ "en": "Ward-specific extra note", "ja": "区独自の注意" }],
      "rule": {
        "collectionDays": ["wed"],
        "schedule": { "en": "Every Wednesday", "ja": "毎週水曜日" },
        "putOutBy": "08:00"
      }
    }
  ]
}
```

| Field | Notes |
|---|---|
| `category` | **Code only.** Must be a key in `src/i18n/categories.js`: `burnable`, `non_burnable`, `plastic`, `pet_bottle`, `bottles_cans`, `paper`, `hazardous`, `bulky`, `unknown`. Unknown codes show as "Unknown". |
| `bbox` | Normalized 0–1 relative to the **submitted** JPEG, origin top-left. Pixel boxes also work if `image.width/height` is sent. `null` = list only, no box. |
| `confidence` | 0–1. Under `CONFIDENCE_THRESHOLD` (0.6, in `contract.js`) the card shows "Not sure" plus `alternatives`. |
| `label` | Optional `{ en, ja }`. If missing, the category name is shown. |
| `noteKeys` | Keys in `src/i18n/notes.js` (reusable tips). `notes` = optional free text `{ en, ja }` (e.g. from the Data CSV). |
| `rule.collectionDays` | `mon`…`sun`. Empty/missing shows "No collection day info". |

## Bilingual rule

There is no runtime translation. All UI copy lives in `src/i18n/strings.js`; category names/instructions in `categories.js`; tips in `notes.js`. Any text the backend sends must be `{ "en": "...", "ja": "..." }`. Switching language just re-renders and never refetches.

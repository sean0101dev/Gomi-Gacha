/**
 * Analyze API data contract (shared with Backend + App). Full example: docs/UI_DATA_CONTRACT.md
 *
 * Request:  POST {VITE_API_BASE_URL}/api/v1/analyze   multipart/form-data
 *           image: JPEG file, region_id: "JP-131148" (Nakano)
 *
 * @typedef {{ en: string, ja: string }} Localized   Bilingual text. A plain string is also accepted.
 *
 * @typedef {Object} BBox      Normalized 0–1, relative to the submitted image (top-left origin).
 *                             Pixel boxes are accepted if `image.width/height` is also sent.
 * @property {number} x
 * @property {number} y
 * @property {number} width
 * @property {number} height
 *
 * @typedef {Object} Alternative
 * @property {string} category        Category code, see src/i18n/categories.js
 * @property {string|null} [sortingCategory]  Display label from the analyze API.
 * @property {number} confidence      0–1
 *
 * @typedef {Object} Rule
 * @property {Array<'mon'|'tue'|'wed'|'thu'|'fri'|'sat'|'sun'>} collectionDays
 * @property {Localized} [schedule]   e.g. { en: "1st & 3rd Saturday", ja: "第1・第3土曜日" }
 * @property {string} [putOutBy]      "08:00"
 *
 * @typedef {Object} DetectedItem
 * @property {string} id
 * @property {string} category        Category code for local presentation
 * @property {string|null} [sortingCategory]  Display label from the analyze API.
 * @property {Localized} [label]      What the object is, e.g. "PET bottle". Falls back to category name.
 * @property {number} confidence      0–1
 * @property {BBox|null} bbox
 * @property {Alternative[]} [alternatives]
 * @property {string[]} [noteKeys]    Keys into src/i18n/notes.js
 * @property {Localized[]} [notes]    Extra ward-specific footnotes
 * @property {Rule|null} [rule]
 *
 * @typedef {Object} AnalyzeResponse
 * @property {string} [requestId]
 * @property {{ id: string, name: Localized }} [ward]
 * @property {{ width: number, height: number }} [image]
 * @property {DetectedItem[]} items
 * @property {boolean} [isMock]
 */

/** Below this, a card shows "Not sure" and lists alternatives. */
export const CONFIDENCE_THRESHOLD = 0.6;

const clamp01 = value => Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));

/** Accepts normalized or pixel boxes; returns a normalized box that stays inside the image, or null. */
export function normalizeBox(box, image) {
  if (!box) return null;
  let { x, y, width, height } = box;
  if (![x, y, width, height].every(Number.isFinite)) return null;
  if ([x, y, width, height].some(value => value > 1) && image?.width && image?.height) {
    x /= image.width; width /= image.width;
    y /= image.height; height /= image.height;
  }
  x = clamp01(x); y = clamp01(y);
  width = Math.min(clamp01(width), 1 - x);
  height = Math.min(clamp01(height), 1 - y);
  return width > 0 && height > 0 ? { x, y, width, height } : null;
}

/** Make any backend/mock payload safe for the UI. Language-agnostic: switching EN/JA never refetches. */
export function normalizeResponse(raw) {
  const items = Array.isArray(raw?.items) ? raw.items : [];
  return {
    requestId: raw?.requestId ?? null,
    ward: raw?.ward ?? null,
    isMock: Boolean(raw?.isMock),
    items: items.map((item, index) => ({
      id: String(item?.id ?? `item-${index + 1}`),
      category: typeof item?.category === 'string' ? item.category : 'unknown',
      sortingCategory: typeof item?.sortingCategory === 'string' ? item.sortingCategory.trim() || null : null,
      status: item?.status ?? 'identified',
      label: item?.label ?? null,
      confidence: clamp01(Number(item?.confidence)),
      bbox: normalizeBox(item?.bbox, raw?.image),
      alternatives: (Array.isArray(item?.alternatives) ? item.alternatives : [])
        .filter(alt => typeof alt?.category === 'string')
        .map(alt => ({
          category: alt.category,
          sortingCategory: typeof alt.sortingCategory === 'string' ? alt.sortingCategory.trim() || null : null,
          confidence: alt.confidence == null ? null : clamp01(Number(alt.confidence)),
          condition: alt.condition ?? null,
        }))
        .sort((a, b) => b.confidence - a.confidence),
      noteKeys: Array.isArray(item?.noteKeys) ? item.noteKeys : [],
      notes: Array.isArray(item?.notes) ? item.notes : [],
      rule: item?.rule ? {
        collectionDays: Array.isArray(item.rule.collectionDays) ? item.rule.collectionDays : [],
        schedule: item.rule.schedule ?? null,
        putOutBy: item.rule.putOutBy ?? null,
      } : null,
    })),
  };
}

import { normalizeResponse } from './contract.js';
import { mockEmptyResponse, mockResponse } from './mockResponse.js';

const API_BASE_URL = import.meta.env?.VITE_API_BASE_URL?.replace(/\/$/, '') ?? '';
const ANALYZE_PATH = '/api/v1/analyze';
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const NAKANO_REGION_ID = 'JP-131148';

/**
 * Sends the exact JPEG Blob handed off by CameraCapture's onCapture callback.
 * The API accepts multipart fields `image` (required) and `region_id` (optional).
 */
export async function analyzeImage(blob, { wardId = 'nakano', regionId, signal, forceMock = false } = {}) {
  const scenario = new URLSearchParams(window.location.search).get('mock');
  if (forceMock || scenario) return mockAnalyze(scenario, signal);

  if (!(blob instanceof Blob) || !blob.size) throw new Error('The captured photo is empty. Please scan again.');
  if (blob.type !== 'image/jpeg') throw new Error('The captured photo must be a JPEG. Please scan again.');
  if (blob.size > MAX_IMAGE_BYTES) throw new Error('The captured photo exceeds the backend 10 MB limit. Please scan again.');

  const endpoint = new URL(`${API_BASE_URL}${ANALYZE_PATH}`, window.location.href);
  if (window.location.protocol === 'https:' && endpoint.protocol !== 'https:') {
    throw new Error('The backend uses HTTP, which browsers block from this HTTPS page. Use an HTTPS backend or a same-origin HTTPS proxy.');
  }

  const body = new FormData();
  body.append('image', blob, 'scan.jpg');
  if (regionId || wardId === 'nakano') body.append('region_id', regionId || NAKANO_REGION_ID);

  let response;
  try {
    response = await fetch(endpoint, { method: 'POST', body, signal, headers: { Accept: 'application/json' } });
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new Error(`Could not reach the analyze API. Check backend availability and CORS for ${window.location.origin}.`, { cause: error });
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Analyze API failed (HTTP ${response.status})${detail ? `: ${detail.slice(0, 300)}` : ''}`);
  }

  let payload;
  try {
    payload = await response.json();
  } catch (error) {
    throw new Error('Analyze API returned invalid JSON.', { cause: error });
  }
  return normalizeResponse(mapAnalyzeResponse(payload));
}

/** Map the backend's OpenAPI AnalyzeResponse into the UI's bilingual item contract. */
export function mapAnalyzeResponse(raw) {
  const items = Array.isArray(raw?.items) ? raw.items : [];
  return {
    requestId: null,
    ward: { id: NAKANO_REGION_ID, name: { en: raw?.municipality || 'Nakano City', ja: '中野区' } },
    catalogVersion: raw?.catalog_version ?? null,
    isMock: false,
    items: items.map((item, index) => {
      const category = item?.status === 'conditional' && !item?.sorting_category
        ? 'conditional' : mapCategory(item?.sorting_category);
      const name = typeof item?.name === 'string' ? item.name : '';
      const label = name || item?.sorting_category || 'Unknown item';
      const instructions = (Array.isArray(item?.preparation) ? item.preparation : [])
        .filter(text => typeof text === 'string' && text.length > 0);
      const bbox = Array.isArray(item?.bbox) && item.bbox.length === 4
        ? { x: item.bbox[0], y: item.bbox[1], width: item.bbox[2] - item.bbox[0], height: item.bbox[3] - item.bbox[1] }
        : null;

      return {
        id: item?.id ?? `item-${index + 1}`,
        category: item?.status === 'unidentified' ? 'unknown' : category,
        sortingCategory: item?.status === 'unidentified' ? null : item?.sorting_category,
        label: { en: label, ja: name || label },
        confidence: item?.identification_confidence ?? 0,
        bbox,
        status: ['identified', 'conditional', 'unidentified'].includes(item?.status) ? item.status : 'identified',
        alternatives: (Array.isArray(item?.outcomes) ? item.outcomes : [])
          .filter(outcome => typeof outcome?.sorting_category === 'string' && outcome.sorting_category.trim())
          .map(outcome => ({
            category: mapCategory(outcome.sorting_category),
            sortingCategory: outcome.sorting_category,
            confidence: null,
            condition: outcome.condition || null,
          })),
        notes: instructions.map(text => ({ en: text, ja: text })),
        noteKeys: [],
        rule: null,
      };
    }),
  };
}

function mapCategory(value) {
  const key = String(value ?? '').trim().toLowerCase().replace(/[(),]/g, '').replace(/[\s-]+/g, '_');
  const aliases = {
    burnable: 'burnable', combustible: 'burnable', 'burnable_waste': 'burnable', 'combustible_waste': 'burnable', '可燃ごみ': 'burnable', '燃やすごみ': 'burnable',
    non_burnable: 'non_burnable', noncombustible: 'non_burnable', 'non_burnable_waste': 'non_burnable', ceramics_glass_metal: 'non_burnable', 'ceramics_glass_and_metal_waste': 'non_burnable', 'ceramics_glass_metal_waste': 'non_burnable', '陶器・ガラス・金属ごみ': 'non_burnable', '不燃ごみ': 'non_burnable',
    plastic: 'plastic', plastics: 'plastic', 'plastic_waste': 'plastic', recyclable_plastics: 'plastic', '資源プラスチック': 'plastic', 'プラスチック': 'plastic',
    pet_bottle: 'pet_bottle', pet_bottles: 'pet_bottle', pet_bottle_collection: 'pet_bottle', 'ペットボトル': 'pet_bottle',
    bottle: 'bottles_cans', bottles: 'bottles_cans', can: 'bottles_cans', cans: 'bottles_cans', bottles_cans: 'bottles_cans', bottles_cans_pet: 'bottles_cans', can_collection: 'bottles_cans', 'bottles_cans_and_pet_bottles': 'bottles_cans', 'bottles_and_cans': 'bottles_cans', 'pet_bottle_beverage_bottle': 'pet_bottle', 'びん・缶・ペットボトル': 'bottles_cans', 'びん・缶': 'bottles_cans', 'びん': 'bottles_cans', '缶': 'bottles_cans',
    paper: 'paper', cardboard: 'paper', community_paper: 'paper', 'paper_and_cardboard_community_collection': 'paper', '古紙（集団回収）': 'paper', '古紙': 'paper', '紙': 'paper',
    hazardous: 'hazardous', 'hazardous_waste': 'hazardous', '有害ごみ': 'hazardous',
    bulky: 'bulky', bulky_waste: 'bulky', oversized: 'bulky', '粗大ごみ': 'bulky',
  };
  return aliases[key] ?? aliases[({
    dropoff_dry_batteries: 'hazardous',
    dropoff_fluorescent_tubes: 'hazardous',
    dry_cell_and_button_batteries_drop_off: 'hazardous',
    fluorescent_tubes_drop_off: 'hazardous',
  })[key]] ?? 'unknown';
}

function mockAnalyze(scenario, signal, delay = 900) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      if (scenario === 'error') reject(new Error('Mock analyze error'));
      else resolve(normalizeResponse(scenario === 'empty' ? mockEmptyResponse : mockResponse));
    }, delay);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    }, { once: true });
  });
}

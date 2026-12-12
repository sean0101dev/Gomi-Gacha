import { beforeEach, describe, expect, it, vi } from 'vitest';
import { analyzeImage, mapAnalyzeResponse } from '../src/api/analyze.js';

const payload = {
  municipality: 'Nakano City, Tokyo',
  catalog_version: 'nakano-test',
  item_number: 1,
  items: [{
    id: 'item-1',
    status: 'identified',
    name: 'PET beverage bottle',
    sorting_category: 'PET bottle collection',
    preparation: ['Remove the label and cap.'],
    outcomes: [],
    rules: [{ instruction_en: 'Remove the label and cap.' }],
    identification_confidence: 0.87,
    bbox: [0.1, 0.2, 0.6, 0.9],
  }],
};

describe('real analyze API integration', () => {
  beforeEach(() => { vi.unstubAllGlobals(); });

  it('maps backend observations without mock data or duplicated instructions', () => {
    const result = mapAnalyzeResponse(payload);
    expect(result.isMock).toBe(false);
    expect(result.catalogVersion).toBe('nakano-test');
    expect(result.ward.name.en).toBe('Nakano City, Tokyo');
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      category: 'pet_bottle', confidence: 0.87,
      bbox: { x: 0.1, y: 0.2, width: 0.5, height: 0.7 },
      notes: [{ en: 'Remove the label and cap.', ja: 'Remove the label and cap.' }],
    });
  });

  it('maps real catalog labels to supported UI categories', () => {
    const labels = {
      'Burnable waste': 'burnable',
      'Ceramics, glass, and metal waste': 'non_burnable',
      'Recyclable plastics': 'plastic',
      'Bottles, cans, and PET bottles': 'bottles_cans',
      'Paper and cardboard (community collection)': 'paper',
      'Can collection': 'bottles_cans',
      'Bulky waste': 'bulky',
    };
    for (const [label, category] of Object.entries(labels)) {
      expect(mapAnalyzeResponse({ ...payload, items: [{ ...payload.items[0], sorting_category: label }] }).items[0].category).toBe(category);
    }
  });

  it('preserves conditional sorting choices without inventing probabilities', async () => {
    const conditional = { ...payload, items: [{
      ...payload.items[0], status: 'conditional', sorting_category: null,
      outcomes: [{ condition: 'If clean', sorting_category: 'Recyclable plastics' },
        { condition: 'If soiled', sorting_category: 'Combustible waste' },
        { condition: 'If accepted', sorting_category: 'Special recycling' }],
    }] };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => conditional }));
    const result = await analyzeImage(new Blob(['jpeg'], { type: 'image/jpeg' }));
    expect(result.items[0].status).toBe('conditional');
    expect(result.items[0].category).toBe('conditional');
    expect(result.items[0].alternatives).toEqual([
      { category: 'plastic', sortingCategory: 'Recyclable plastics', confidence: null, condition: 'If clean' },
      { category: 'burnable', sortingCategory: 'Combustible waste', confidence: null, condition: 'If soiled' },
      { category: 'unknown', sortingCategory: 'Special recycling', confidence: null, condition: 'If accepted' },
    ]);
  });

  it('uses the same-origin live endpoint with the Nakano region by default', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => payload });
    vi.stubGlobal('fetch', fetchMock);
    const result = await analyzeImage(new Blob(['jpeg'], { type: 'image/jpeg' }));
    expect(fetchMock).toHaveBeenCalledOnce();
    const [endpoint, request] = fetchMock.mock.calls[0];
    expect(endpoint.pathname).toBe('/api/v1/analyze');
    expect(endpoint.origin).toBe(window.location.origin);
    expect(request.method).toBe('POST');
    expect(request.headers).toEqual({ Accept: 'application/json' });
    const body = request.body;
    expect(body.get('region_id')).toBe('JP-131148');
    expect(body.get('image').name).toBe('scan.jpg');
    expect(result.isMock).toBe(false);
  });

  it('reports backend errors and retains explicit sample previews', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 502, text: async () => 'Model unavailable' }));
    await expect(analyzeImage(new Blob(['jpeg'], { type: 'image/jpeg' }))).rejects.toThrow('HTTP 502');
    vi.stubGlobal('fetch', vi.fn());
    const sample = await analyzeImage(new Blob(['jpeg'], { type: 'image/jpeg' }), { forceMock: true });
    expect(sample.isMock).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });
});

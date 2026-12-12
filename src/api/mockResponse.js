/**
 * Realistic mock of the backend's AnalyzeResponse (see contract.js).
 * Boxes line up with src/assets/sample-trash.svg, so "Try with a sample photo"
 * shows correctly placed outlines. Collection days are PLACEHOLDERS until
 * the Data teammate's ward CSV is wired in.
 */
export const mockResponse = {
  requestId: 'mock-0001',
  isMock: true,
  ward: { id: 'nakano', name: { en: 'Nakano City', ja: '中野区' } },
  image: { width: 600, height: 600 },
  items: [
    {
      id: 'item-1',
      category: 'pet_bottle',
      label: { en: 'PET bottle', ja: 'ペットボトル' },
      confidence: 0.94,
      bbox: { x: 0.08, y: 0.14, width: 0.22, height: 0.72 },
      alternatives: [{ category: 'plastic', confidence: 0.04 }],
      noteKeys: ['pet_cap_label', 'rinse', 'crush'],
      rule: { collectionDays: ['wed'], putOutBy: '08:00' },
    },
    {
      id: 'item-2',
      category: 'bottles_cans',
      label: { en: 'Aluminum can', ja: 'アルミ缶' },
      confidence: 0.88,
      bbox: { x: 0.36, y: 0.46, width: 0.2, height: 0.4 },
      alternatives: [{ category: 'non_burnable', confidence: 0.07 }],
      noteKeys: ['rinse', 'spray_can'],
      rule: { collectionDays: ['wed'], putOutBy: '08:00' },
    },
    {
      id: 'item-3',
      category: 'plastic',
      label: { en: 'Plastic food tray', ja: 'プラスチックの容器' },
      confidence: 0.71,
      bbox: { x: 0.6, y: 0.12, width: 0.32, height: 0.3 },
      alternatives: [{ category: 'burnable', confidence: 0.22 }],
      noteKeys: ['rinse', 'dirty_plastic'],
      rule: { collectionDays: ['tue'], putOutBy: '08:00' },
    },
    {
      id: 'item-4',
      category: 'paper',
      label: { en: 'Pizza box', ja: 'ピザの箱' },
      confidence: 0.52,
      bbox: { x: 0.6, y: 0.5, width: 0.34, height: 0.36 },
      alternatives: [{ category: 'burnable', confidence: 0.41 }, { category: 'plastic', confidence: 0.04 }],
      noteKeys: ['greasy_paper', 'cardboard_flatten'],
      notes: [{ en: 'Tear off the clean lid for paper; the greasy base is Burnable.', ja: 'きれいなふたは古紙へ、油で汚れた底は燃やすごみへ。' }],
      rule: { collectionDays: ['fri'], schedule: { en: 'Every Friday', ja: '毎週金曜日' }, putOutBy: '08:00' },
    },
  ],
};

export const mockEmptyResponse = { ...mockResponse, requestId: 'mock-empty', items: [] };

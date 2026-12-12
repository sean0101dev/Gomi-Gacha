import { describe, expect, it } from 'vitest';
import { strings, translate, pick } from '../src/i18n/strings.js';
import { categories } from '../src/i18n/categories.js';
import { notes } from '../src/i18n/notes.js';
import { mockResponse } from '../src/api/mockResponse.js';
import { normalizeBox, normalizeResponse } from '../src/api/contract.js';

const keys = (tree, prefix = '') => Object.entries(tree).flatMap(([key, value]) =>
  typeof value === 'object' ? keys(value, `${prefix}${key}.`) : [`${prefix}${key}`]).sort();

describe('static EN/JA copy', () => {
  it('has the same keys in both languages', () => {
    expect(keys(strings.ja)).toEqual(keys(strings.en));
  });
  it('has both languages for every category and note', () => {
    Object.values(categories).forEach(c => ['name', 'how'].forEach(f => { expect(c[f].en).toBeTruthy(); expect(c[f].ja).toBeTruthy(); }));
    Object.values(notes).forEach(n => { expect(n.en).toBeTruthy(); expect(n.ja).toBeTruthy(); });
  });
  it('only uses categories and notes the dictionaries know', () => {
    mockResponse.items.forEach(item => {
      expect(categories[item.category]).toBeTruthy();
      item.alternatives.forEach(alt => expect(categories[alt.category]).toBeTruthy());
      item.noteKeys.forEach(key => expect(notes[key]).toBeTruthy());
    });
  });
  it('interpolates and falls back', () => {
    expect(translate('ja', 'results.foundOther', { count: 3 })).toBe('3件見つかりました');
    expect(translate('ja', 'missing.key')).toBe('missing.key');
    expect(pick({ en: 'Can', ja: '缶' }, 'ja')).toBe('缶');
    expect(pick('plain', 'ja')).toBe('plain');
  });
});

describe('response contract', () => {
  it('converts pixel boxes and clamps to the image', () => {
    expect(normalizeBox({ x: 300, y: 0, width: 600, height: 300 }, { width: 600, height: 600 }))
      .toEqual({ x: 0.5, y: 0, width: 0.5, height: 0.5 });
    expect(normalizeBox({ x: 0.5, y: 0.5, width: 0, height: 0.2 })).toBeNull();
  });
  it('fills defaults for sparse items', () => {
    const { items } = normalizeResponse({ items: [{ confidence: '0.4' }] });
    expect(items[0]).toMatchObject({ id: 'item-1', category: 'unknown', confidence: 0.4, bbox: null, alternatives: [], rule: null });
  });
});

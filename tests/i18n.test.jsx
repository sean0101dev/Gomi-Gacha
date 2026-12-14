import { describe, expect, it } from 'vitest';
import { strings, translate } from '../src/i18n/strings.js';

function keys(tree, prefix = '') {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === 'object' ? keys(value, prefix + key + '.') : [prefix + key]).sort();
}

describe('static EN/JA copy', () => {
  it('has the same keys in both languages', () => {
    expect(keys(strings.ja)).toEqual(keys(strings.en));
  });

  it('interpolates the card name and falls back to the key', () => {
    expect(translate('ja', 'card.preview', { name: 'ラムネ' })).toBe('「ラムネ」のコレクションカード');
    expect(translate('ja', 'missing.key')).toBe('missing.key');
  });
});

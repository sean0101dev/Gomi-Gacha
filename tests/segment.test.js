import { describe, expect, it } from 'vitest';
import { segmentAt } from '../src/images/segment.js';

function photo(colourAt, width = 100, height = 80) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) data.set([...colourAt(x, y), 255], (y * width + x) * 4);
  }
  return { data, width, height };
}

describe('tap selection', () => {
  it('retains enclosed contrasting print and isolates the tapped one of two matching packages', () => {
    const image = photo((x, y) => {
      if (y < 12 || y >= 64) return [70, 45, 20];
      if (x > 20 && x < 30 && y > 22 && y < 45) return [253, 245, 230];
      if ((x >= 10 && x < 40) || (x >= 60 && x < 90)) return [170 + y, 45, 54];
      return [70, 45, 20];
    });
    const result = segmentAt(image, { x: .15, y: .4 });
    expect(result.bounds).toEqual([.1, .15, .4, .8]);
    expect(result.mask[32 * 100 + 25]).toBe(1);
    expect(result.mask[32 * 100 + 70]).toBe(0);
  });

  it('allows the selected package to touch an image edge', () => {
    const image = photo((x, y) => x < 40 && y > 19 ? [15, 40, 20] : [180, 50, 50]);
    expect(segmentAt(image, { x: 0, y: 1 }).bounds).toEqual([0, .25, .4, 1]);
  });

  it('rejects ambiguous full-frame and tiny selections', () => {
    expect(segmentAt(photo(() => [50, 50, 50]), { x: .5, y: .5 })).toBeNull();
    const image = photo((x, y) => x === 50 && y === 40 ? [240, 240, 240] : [50, 50, 50]);
    expect(segmentAt(image, { x: .5, y: .5 })).toBeNull();
  });
});

it('automatically isolates a centered high-contrast package and preserves enclosed print', async () => {
  const { autoSegment } = await import('../src/images/autoSegment.js');
  const image = photo((x, y) => {
    if (x >= 27 && x < 73 && y >= 14 && y < 66) {
      return x > 43 && x < 57 && y > 28 && y < 51 ? [240, 230, 210] : [185, 35, 40];
    }
    return [45, 70, 85];
  });
  const result = autoSegment(image);
  expect(result).not.toBeNull();
  expect(result.mask[40 * 100 + 50]).toBe(1);
  expect(result.mask[5 * 100 + 5]).toBe(0);
  expect(result.bounds[0]).toBeGreaterThan(.2);
  expect(result.bounds[2]).toBeLessThan(.8);
});

it('declines a uniform image', async () => {
  const { autoSegment } = await import('../src/images/autoSegment.js');
  expect(autoSegment(photo(() => [50, 50, 50]))).toBeNull();
});

it('only applies bottle constraints when there is evidence of another bottle', async () => {
  const { refineMask } = await import('../src/images/autoDetect.js');
  const bottle = { id: 39, score: .8, box: [.1, .2, .4, .9] };
  const alpha = new Uint8Array(100).fill(255);
  expect(refineMask(alpha, [bottle], 10, 10)).toBe('u2netp');
  expect(alpha[99]).toBe(255);
  expect(refineMask(alpha, [bottle, { id: 39, score: .7, box: [.6, .2, .9, .9] }], 10, 10)).toBe('u2netp+nanodet-bottle');
  expect(alpha[55]).toBe(0);
  expect(alpha[52]).toBe(255);
});

it('does not remove a bowl centered as the possible subject', async () => {
  const { refineMask } = await import('../src/images/autoDetect.js');
  const alpha = new Uint8Array(100).fill(255);
  expect(refineMask(alpha, [{ id: 45, score: .9, box: [.2, .2, .8, .8] }], 10, 10)).toBe('u2netp');
  expect(alpha[55]).toBe(255);
});

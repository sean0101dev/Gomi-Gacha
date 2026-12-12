import { describe, expect, it, vi } from 'vitest';
import { fixedSquareGuide, displayRectToSource, clampRegion } from '../src/camera/crop.js';
import { captureFrame } from '../src/camera/capture.js';

describe('source/display geometry', () => {
  it.each([
    [{ width: 1920, height: 1080 }, { width: 360, height: 480 }, { x: 99, y: 159, width: 162, height: 162 }, { x: 528, y: 108, width: 864, height: 864 }],
    [{ width: 1080, height: 1920 }, { width: 360, height: 480 }, { x: 72, y: 132, width: 216, height: 216 }, { x: 108, y: 528, width: 864, height: 864 }],
    [{ width: 1920, height: 1080 }, { width: 800, height: 300 }, { x: 280, y: 30, width: 240, height: 240 }, { x: 528, y: 108, width: 864, height: 864 }],
    [{ width: 400, height: 400 }, { width: 300, height: 500 }, { x: 30, y: 130, width: 240, height: 240 }, { x: 40, y: 40, width: 320, height: 320 }],
  ])('keeps the guide inside the actual image and maps to native pixels: %j', (source, viewport, expectedGuide, region) => {
    const guide = fixedSquareGuide(source, viewport);
    Object.keys(guide).forEach(key => expect(guide[key]).toBeCloseTo(expectedGuide[key]));
    const actual = displayRectToSource(guide, source, viewport);
    Object.keys(actual).forEach(key => expect(actual[key]).toBeCloseTo(region[key]));
  });
  it('accounts for centered cover cropping', () => {
    const source = { width: 1920, height: 1080 }, viewport = { width: 300, height: 500 };
    const guide = fixedSquareGuide(source, viewport, { fit: 'cover' });
    const region = displayRectToSource(guide, source, viewport, 'cover');
    expect(region.x).toBeCloseTo(700.8); expect(region.y).toBeCloseTo(280.8);
    expect(region.width).toBeCloseTo(518.4); expect(region.height).toBeCloseTo(518.4);
  });
  it('clamps detector rectangles to source bounds and rejects empty or invalid geometry', () => {
    const source = { width: 100, height: 100 };
    expect(clampRegion({ x: -10, y: 90, width: 40, height: 30 }, source)).toEqual({ x: 0, y: 90, width: 30, height: 10 });
    expect(() => clampRegion({ x: 120, y: 0, width: 5, height: 5 }, source)).toThrow();
    expect(() => fixedSquareGuide(source, { width: 0, height: 400 })).toThrow();
    expect(() => fixedSquareGuide(source, source, { fraction: 2 })).toThrow();
  });
});

describe('crop/resize/encode', () => {
  it.each([[2000, 1024], [320, 320]])('caps output without upscaling: %i → %i', async (side, output) => {
    const draw = vi.fn(), encode = vi.fn(callback => callback(new Blob(['jpeg'], { type: 'image/jpeg' })));
    const canvas = { getContext: () => ({ drawImage: draw }), toBlob: encode };
    vi.spyOn(document, 'createElement').mockReturnValueOnce(canvas);
    const video = { readyState: 2, videoWidth: 4000, videoHeight: 3000 };
    const result = await captureFrame(video, { x: 100, y: 200, width: side, height: side });
    expect(draw).toHaveBeenCalledWith(video, 100, 200, side, side, 0, 0, output, output);
    expect(encode).toHaveBeenCalledWith(expect.any(Function), 'image/jpeg', 0.85);
    expect(result).toMatchObject({ width: output, height: output });
  });
  it('honors configurable encoding limits', async () => {
    const canvas = { getContext: () => ({ drawImage: vi.fn() }), toBlob: vi.fn(cb => cb(new Blob(['jpeg'], { type: 'image/jpeg' }))) };
    vi.spyOn(document, 'createElement').mockReturnValueOnce(canvas);
    const result = await captureFrame({ readyState: 2, videoWidth: 800, videoHeight: 800 }, { x: 0, y: 0, width: 800, height: 800 }, { maxEdge: 256, quality: 0.7 });
    expect(result.width).toBe(256); expect(canvas.toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/jpeg', 0.7);
  });
});

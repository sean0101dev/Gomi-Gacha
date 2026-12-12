/** Rectangles are { x, y, width, height }, in native source pixels unless noted.
 * Display assumes centered object-position, no CSS transform/mirroring. */
function positive(...values) {
  if (values.some(value => !Number.isFinite(value) || value <= 0)) throw new Error('The camera layout is not ready. Please try again.');
}
export function displayedImage(source, viewport, fit = 'contain') {
  positive(source.width, source.height, viewport.width, viewport.height);
  if (!['contain', 'cover'].includes(fit)) throw new Error('Unsupported camera object-fit.');
  const scale = Math[fit === 'contain' ? 'min' : 'max'](viewport.width / source.width, viewport.height / source.height);
  const width = source.width * scale, height = source.height * scale;
  return { x: (viewport.width - width) / 2, y: (viewport.height - height) / 2, width, height, scale };
}

export function clampRegion(region, source) {
  positive(source.width, source.height, region.width, region.height);
  if (![region.x, region.y].every(Number.isFinite)) throw new Error('Invalid crop position.');
  const x = Math.max(0, region.x), y = Math.max(0, region.y);
  const right = Math.min(source.width, region.x + region.width);
  const bottom = Math.min(source.height, region.y + region.height);
  positive(right - x, bottom - y);
  return { x, y, width: right - x, height: bottom - y };
}

/** Map a guide relative to the VIDEO element's content box to native pixels. */
export function displayRectToSource(guide, source, viewport, fit = 'contain') {
  const image = displayedImage(source, viewport, fit);
  return clampRegion({ x: (guide.x - image.x) / image.scale, y: (guide.y - image.y) / image.scale,
    width: guide.width / image.scale, height: guide.height / image.scale }, source);
}

/** Fixed guide: 80% of the shorter visible image edge, always inside actual imagery. */
export function fixedSquareGuide(source, viewport, { fit = 'contain', fraction = 0.8 } = {}) {
  if (!Number.isFinite(fraction) || fraction <= 0 || fraction > 1) throw new Error('Invalid guide fraction.');
  const image = displayedImage(source, viewport, fit);
  const width = Math.min(image.width, viewport.width, image.height, viewport.height) * fraction;
  return { x: (viewport.width - width) / 2, y: (viewport.height - width) / 2, width, height: width };
}

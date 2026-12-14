// Work at preview resolution. Grow the connected colour region under the tap,
// then keep enclosed print and highlights as part of the package.
export function segmentAt({ data, width, height }, point) {
  const size = width * height;
  const seed = Math.min(height - 1, Math.max(0, Math.floor(point.y * height))) * width
    + Math.min(width - 1, Math.max(0, Math.floor(point.x * width)));
  const mask = new Uint8Array(size);
  const queue = new Int32Array(size);
  let head = 0;
  let tail = 0;
  function visit(index, value) {
    mask[index] = value;
    queue[tail++] = index;
  }
  function traverse(accept, value) {
    function consider(index, from) {
      if (!mask[index] && accept(index, from)) visit(index, value);
    }
    while (head < tail) {
      const i = queue[head++];
      if (i % width > 0) consider(i - 1, i);
      if (i % width < width - 1) consider(i + 1, i);
      if (i >= width) consider(i - width, i);
      if (i + width < size) consider(i + width, i);
    }
  }
  function distance(i, j) {
    const a = i * 4, b = j * 4;
    return (data[a] - data[b]) ** 2 + (data[a + 1] - data[b + 1]) ** 2 + (data[a + 2] - data[b + 2]) ** 2;
  }
  visit(seed, 1);
  traverse((i, from) => distance(i, seed) < 128 ** 2 && distance(i, from) < 53 ** 2, 1);
  head = tail = 0;
  function markOutside(index) {
    if (!mask[index]) visit(index, 2);
  }
  for (let x = 0; x < width; x++) {
    markOutside(x);
    markOutside(size - width + x);
  }
  for (let y = 0; y < height; y++) {
    markOutside(y * width);
    markOutside(y * width + width - 1);
  }
  traverse(() => true, 2);
  let area = 0, left = width, top = height, right = -1, bottom = -1;
  for (let i = 0; i < size; i++) {
    mask[i] = mask[i] === 2 ? 0 : 1;
    if (!mask[i]) continue;
    area++;
    const x = i % width, y = Math.floor(i / width);
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
  }
  if (area < size * .005 || area > size * .94) return null;
  return { mask, width, height, bounds: [left / width, top / height, (right + 1) / width, (bottom + 1) / height] };
}

export function maskCanvas(region) {
  const canvas = document.createElement('canvas');
  canvas.width = region.width;
  canvas.height = region.height;
  const ctx = canvas.getContext('2d');
  const pixels = ctx.createImageData(canvas.width, canvas.height);
  region.mask.forEach((v, i) => { pixels.data[i * 4 + 3] = v * 255; });
  ctx.putImageData(pixels, 0, 0);
  return canvas;
}

export function cutSubject(image, selection) {
  const w = image.naturalWidth, h = image.naturalHeight;
  const points = selection.points;
  const bounds = points
    ? [Math.min(...points.map(p => p.x)), Math.min(...points.map(p => p.y)), Math.max(...points.map(p => p.x)), Math.max(...points.map(p => p.y))]
    : selection.bounds;
  const x = Math.floor(bounds[0] * w), y = Math.floor(bounds[1] * h);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(bounds[2] * w) - x);
  canvas.height = Math.max(1, Math.ceil(bounds[3] * h) - y);
  const ctx = canvas.getContext('2d');
  ctx.translate(-x, -y);
  if (points) {
    ctx.beginPath();
    points.forEach((p, i) => i ? ctx.lineTo(p.x * w, p.y * h) : ctx.moveTo(p.x * w, p.y * h));
    ctx.closePath();
    ctx.clip();
  }
  ctx.drawImage(image, 0, 0);
  if (selection.alpha) {
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(selection.alpha, 0, 0, w, h);
  }
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob?.size ? resolve(blob) : reject(new Error('Empty cutout')), 'image/png'));
}

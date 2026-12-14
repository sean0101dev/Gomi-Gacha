// A small, local colour-and-position model. This is deliberately conservative:
// when the foreground cannot be distinguished from the border, ask for correction.
export function autoSegment({ data, width, height }) {
  const size = width * height;
  if (width < 3 || height < 3) return null;
  const bins = 16 * 16 * 16;
  const colors = new Uint16Array(size);
  const labels = new Uint8Array(size);
  const fg = new Float32Array(bins), bg = new Float32Array(bins);
  let fgCount = 0, bgCount = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = y * width + x, p = i * 4;
    const c = ((data[p] >> 4) << 8) | ((data[p + 1] >> 4) << 4) | (data[p + 2] >> 4);
    colors[i] = c;
    const dx = (x + .5) / width - .5, dy = (y + .5) / height - .5;
    if ((dx / .25) ** 2 + (dy / .25) ** 2 < 1) { fg[c]++; fgCount++; labels[i] = 1; }
    if (Math.abs(dx) > .43 || Math.abs(dy) > .43) { bg[c]++; bgCount++; }
  }
  // Smooth neighbouring colour bins so noise and lighting gradients do not create holes.
  function smooth(hist) {
    const out = new Float32Array(bins);
    for (let r = 0; r < 16; r++) for (let g = 0; g < 16; g++) for (let b = 0; b < 16; b++) {
      const i = (r << 8) | (g << 4) | b;
      let v = hist[i] * 4;
      if (r) v += hist[i - 256]; if (r < 15) v += hist[i + 256];
      if (g) v += hist[i - 16]; if (g < 15) v += hist[i + 16];
      if (b) v += hist[i - 1]; if (b < 15) v += hist[i + 1];
      out[i] = v;
    }
    return out;
  }
  const f = smooth(fg), b = smooth(bg);
  let separation = 0;
  for (let i = 0; i < bins; i++) separation += Math.abs(f[i] / fgCount - b[i] / bgCount);
  if (separation < 1.2) return null;
  const score = new Float32Array(size);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = y * width + x, dx = (x + .5) / width - .5, dy = (y + .5) / height - .5;
    const prior = 1.2 - 5 * (dx * dx + dy * dy);
    score[i] = Math.log((f[colors[i]] / fgCount + .0003) / (b[colors[i]] / bgCount + .0003)) + prior;
    labels[i] = score[i] > 0 ? 1 : 0;
    if (x === 0 || y === 0 || x === width - 1 || y === height - 1) labels[i] = 0;
  }
  // Edge-aware local relaxation joins print to the package without smoothing across strong edges.
  for (let pass = 0; pass < 6; pass++) {
    const reverse = pass % 2;
    for (let n = 0; n < size; n++) {
      const i = reverse ? size - 1 - n : n, x = i % width, y = (i / width) | 0;
      if (!x || !y || x === width - 1 || y === height - 1) continue;
      let s = score[i];
      for (const j of [i - 1, i + 1, i - width, i + width]) {
        const a = i * 4, c = j * 4;
        const d = Math.abs(data[a] - data[c]) + Math.abs(data[a + 1] - data[c + 1]) + Math.abs(data[a + 2] - data[c + 2]);
        s += (labels[j] ? 1 : -1) * (d < 45 ? .65 : .15);
      }
      labels[i] = s > 0 ? 1 : 0;
    }
  }
  // Retain the foreground component closest to the centre, then fill enclosed print.
  const seen = new Uint8Array(size), queue = new Int32Array(size);
  let best = null, bestScore = 0;
  for (let start = 0; start < size; start++) {
    if (!labels[start] || seen[start]) continue;
    let head = 0, tail = 0, proximity = 0;
    queue[tail++] = start; seen[start] = 1;
    while (head < tail) {
      const i = queue[head++], x = i % width, y = (i / width) | 0;
      proximity += Math.max(0, 1 - Math.hypot(x / width - .5, y / height - .5) * 2);
      for (const j of [i - 1, i + 1, i - width, i + width]) {
        if (j >= 0 && j < size && labels[j] && !seen[j] && Math.abs(j % width - x) + Math.abs(((j / width) | 0) - y) === 1) { seen[j] = 1; queue[tail++] = j; }
      }
    }
    if (proximity > bestScore) { bestScore = proximity; best = queue.slice(0, tail); }
  }
  if (!best || best.length < size * .02 || best.length > size * .85) return null;
  const mask = new Uint8Array(size);
  for (const i of best) mask[i] = 1;
  let head = 0, tail = 0;
  function outside(i) { if (!mask[i]) { mask[i] = 2; queue[tail++] = i; } }
  for (let x = 0; x < width; x++) { outside(x); outside(size - width + x); }
  for (let y = 0; y < height; y++) { outside(y * width); outside(y * width + width - 1); }
  while (head < tail) {
    const i = queue[head++], x = i % width;
    if (x) outside(i - 1); if (x < width - 1) outside(i + 1);
    if (i >= width) outside(i - width); if (i + width < size) outside(i + width);
  }
  let left = width, top = height, right = 0, bottom = 0;
  for (let i = 0; i < size; i++) {
    mask[i] = mask[i] === 2 ? 0 : 1;
    if (mask[i]) { const x = i % width, y = (i / width) | 0; left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y); }
  }
  return { mask, width, height, bounds: [left / width, top / height, (right + 1) / width, (bottom + 1) / height] };
}

// U²-NetP (Apache-2.0): https://github.com/xuebinqin/U-2-Net
// ONNX export: https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx
let sessionPromise;
async function modelSession() {
  if (!sessionPromise) {
    sessionPromise = Promise.all([import('onnxruntime-web/wasm'), import('./u2netp.onnx?url'), import('../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url')]).then(async ([ort, model, wasm]) => {
      ort.env.wasm.wasmPaths = { wasm: wasm.default };
      ort.env.wasm.numThreads = 1;
      return { ort, session: await ort.InferenceSession.create(model.default, { executionProviders: ['wasm'] }) };
    }).catch(error => { sessionPromise = null; throw error; });
  }
  return sessionPromise;
}

// For upright bottles and slanted long objects, estimate the centreline
// from narrow end sections. Limit only large, unilateral protrusions.
function trimBranches(mask, method, aspect) {
  const rows = [];
  for (let y = 0; y < 320; y++) {
    const row = mask.subarray(y * 320, (y + 1) * 320);
    const left = row.indexOf(1);
    if (left < 0) continue;
    const right = row.lastIndexOf(1);
    rows.push({ y, left, right, center: (left + right) / 2 });
  }
  const n = rows.length;
  if (n < 100) return false;
  const median = values => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
  const body = rows.slice(Math.floor(n * .48), Math.floor(n * .83));
  const width = median(body.map(row => row.right - row.left));
  const bottle = method.endsWith('bottle');
  const head = rows.slice(Math.floor(n * .04), Math.floor(n * .11));
  const tail = rows.slice(Math.floor(n * .75), Math.floor(n * .86));
  const start = median(head.map(row => row.center));
  const end = median(tail.map(row => row.center));
  const slope = (end - start) / (n * .73);
  if (!bottle && (Math.abs(slope) < .25 || width > n * .42 || width < 12)) return false;
  // Sample across the long axis in photograph space (the network input
  // is square). Mirror the shorter side with tolerance for perspective.
  const axis = bottle ? median(body.map(row => row.center)) : start;
  const dx = bottle ? 0 : slope;
  const dy = -dx * aspect * aspect;
  const origin = rows[0].y + n * .075;
  const spans = new Map();
  function project(x, y) {
    const distance = (x - axis - dx * (y - origin)) / (1 - dx * dy);
    return { slice: Math.round(y - dy * distance), distance };
  }
  for (const row of rows) {
    for (let x = row.left; x <= row.right; x++) {
      if (!mask[row.y * 320 + x]) continue;
      const { slice, distance } = project(x, row.y);
      const span = spans.get(slice) || [0, 0];
      span[0] = Math.min(span[0], distance);
      span[1] = Math.max(span[1], distance);
      spans.set(slice, span);
    }
  }
  const slices = [...spans.keys()].sort((a, b) => a - b);
  const middle = slices.slice(Math.floor(slices.length * .4), Math.floor(slices.length * .7));
  const bodyRadius = median(middle.map(slice => {
    const [left, right] = spans.get(slice);
    return (right - left) / 2;
  }));
  const limits = new Map();
  const minRadius = width / (1 - dx * dy) * .19;
  for (const slice of spans.keys()) {
    const radii = [];
    for (let offset = -3; offset <= 3; offset++) {
      const span = spans.get(slice + offset);
      if (span) radii.push(Math.min(-span[0], span[1]));
    }
    const near = median(radii);
    const [left, right] = spans.get(slice);
    const far = Math.max(-left, right);
    // Allow a displaced axis on tilted subjects, but keep a shadow
    // from widening the base beyond the measured body diameter.
    let radius = Math.max(minRadius, near) + minRadius * (bottle ? .13 : .32);
    if (!bottle && slice > middle[0]) {
      radius = Math.min(bodyRadius, Math.max(radius, Math.min(far, bodyRadius * .88)));
    }
    if (bottle && near < minRadius * .4) radius = 0;
    limits.set(slice, radius);
  }
  // A one-sided flare after a taper is often a cast shadow. Stop the
  // contour widening again near the base of a tilted object.
  if (!bottle) {
    let previous = bodyRadius;
    for (const slice of slices.slice(Math.floor(slices.length * .73))) {
      const radius = Math.min(previous, limits.get(slice));
      limits.set(slice, radius);
      previous = radius;
    }
  }
  let trimmed = false;
  for (const row of rows) {
    for (let x = row.left; x <= row.right; x++) {
      const { slice, distance } = project(x, row.y);
      if (!limits.get(slice) || Math.abs(distance) > limits.get(slice)) {
        mask[row.y * 320 + x] = 0;
        trimmed = true;
      }
    }
  }
  return trimmed;
}

// Preserve enclosed artwork even when a dark printed patch looks like
// the background. Only fill fully enclosed gaps, never the outside edge.
function fillPrint(mask, alpha) {
  const outside = new Uint8Array(mask.length);
  const queue = [];
  function visit(index) {
    if (mask[index] || outside[index]) return;
    outside[index] = 1;
    queue.push(index);
  }
  for (let i = 0; i < 320; i++) {
    visit(i);
    visit(319 * 320 + i);
    visit(i * 320);
    visit(i * 320 + 319);
  }
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head];
    if (i % 320) visit(i - 1);
    if (i % 320 < 319) visit(i + 1);
    if (i >= 320) visit(i - 320);
    if (i < 319 * 320) visit(i + 320);
  }
  for (let i = 0; i < mask.length; i++) {
    if (!outside[i] && !mask[i]) {
      mask[i] = 1;
      alpha[i] = 255;
    }
  }
}

export async function selectAtPoint(blob, point) {
  let selection;
  await modelCutout(blob, { point, onSelection: value => { selection = value; } });
  return selection;
}

async function modelCutout(blob, { onBounds, onSelection, point } = {}) {
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 320;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bitmap, 0, 0, 320, 320);
    const pixels = ctx.getImageData(0, 0, 320, 320).data;
    const plane = 320 * 320, input = new Float32Array(plane * 3);
    let max = 0;
    for (let i = 0; i < plane; i++) max = Math.max(max, pixels[i * 4], pixels[i * 4 + 1], pixels[i * 4 + 2]);
    if (!max) return null;
    const means = [.485, .456, .406], deviations = [.229, .224, .225];
    for (let c = 0; c < 3; c++) for (let i = 0; i < plane; i++) input[c * plane + i] = (pixels[i * 4 + c] / max - means[c]) / deviations[c];
    const detectionPromise = import('./autoDetect.js').then(({ detectObjects }) => detectObjects(bitmap)).catch(() => []);
    const { ort, session } = await modelSession();
    const result = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, 320, 320]) });
    const prediction = result[session.outputNames[0]].data;
    let low = Infinity, high = -Infinity;
    for (const v of prediction) { low = Math.min(low, v); high = Math.max(high, v); }
    if (high - low < .01) return null;
    const alpha = document.createElement('canvas'); alpha.width = alpha.height = 320;
    const alphaCtx = alpha.getContext('2d');
    const image = alphaCtx.createImageData(320, 320);
    const normalized = new Uint8Array(plane);
    for (let i = 0; i < plane; i++) normalized[i] = Math.max(0, Math.min(255, Math.round((prediction[i] - low) / (high - low) * 255)));
    const { refineMask } = await import('./autoDetect.js');
    const detections = await detectionPromise;
    const method = refineMask(normalized, detections, 320, 320, point);
    const seen = new Uint8Array(plane), queue = new Int32Array(plane);
    let best = null, bestScore = 0;
    for (let start = 0; start < plane; start++) {
      if (normalized[start] < 128 || seen[start]) continue;
      let head = 0, tail = 0, score = 0;
      queue[tail++] = start; seen[start] = 1;
      while (head < tail) {
        const i = queue[head++], x = i % 320, y = (i / 320) | 0;
        // Prefer a centred, confident component over a larger peripheral distraction.
        const radial = Math.hypot(x / 320 - .5, y / 320 - .5);
        score += (normalized[i] / 255) * Math.max(.06, 1 - radial * 1.8);
        for (const j of [i - 1, i + 1, i - 320, i + 320]) {
          if (j >= 0 && j < plane && !seen[j] && normalized[j] >= 128 && Math.abs(j % 320 - x) + Math.abs(((j / 320) | 0) - y) === 1) { seen[j] = 1; queue[tail++] = j; }
        }
      }
      if (point) {
        const index = Math.min(319, Math.floor(point.y * 320)) * 320 + Math.min(319, Math.floor(point.x * 320));
        if (!queue.subarray(0, tail).includes(index)) continue;
      }
      if (score > bestScore) { bestScore = score; best = queue.slice(0, tail); }
    }
    if (!best || best.length < plane * .005 || best.length > plane * .96) return null;
    const selected = new Uint8Array(plane);
    for (const i of best) selected[i] = 1;
    const trimmed = trimBranches(selected, method, bitmap.width / bitmap.height);
    fillPrint(selected, normalized);
    // Keep the two-pixel soft edge around the selected component.
    for (const i of best) {
      if (!selected[i]) continue;
      const x = i % 320, y = (i / 320) | 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx >= 0 && xx < 320 && yy >= 0 && yy < 320 && normalized[yy * 320 + xx] < 128) selected[yy * 320 + xx] = 1;
      }
    }
    let left = 320, top = 320, right = -1, bottom = -1;
    for (let i = 0; i < plane; i++) {
      if (!selected[i]) continue;
      image.data[i * 4 + 3] = Math.min(255, Math.max(0, (normalized[i] - 42) * 1.48));
      if (normalized[i] >= 128) { const x = i % 320, y = (i / 320) | 0; left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y); }
    }
    alphaCtx.putImageData(image, 0, 0);
    left = Math.max(0, left - 2);
    top = Math.max(0, top - 2);
    right = Math.min(319, right + 2);
    bottom = Math.min(319, bottom + 2);
    if (onSelection) {
      onSelection({ alpha, bounds: [left / 320, top / 320, (right + 1) / 320, (bottom + 1) / 320] });
      return;
    }
    const x = Math.floor(left / 320 * bitmap.width), y = Math.floor(top / 320 * bitmap.height);
    const output = document.createElement('canvas');
    output.width = Math.max(1, Math.ceil((right + 1) / 320 * bitmap.width) - x);
    output.height = Math.max(1, Math.ceil((bottom + 1) / 320 * bitmap.height) - y);
    const out = output.getContext('2d');
    out.drawImage(bitmap, -x, -y);
    out.globalCompositeOperation = 'destination-in';
    out.drawImage(alpha, -x, -y, bitmap.width, bitmap.height);
    onBounds?.([x / bitmap.width, y / bitmap.height, (x + output.width) / bitmap.width, (y + output.height) / bitmap.height], trimmed ? method + '+axis' : method);
    return await new Promise(resolve => output.toBlob(resolve, 'image/png'));
  } finally { bitmap.close(); }
}

// Keep the lightweight color path available when the model cannot load or
// cannot find a foreground. Both paths stay on this device.
export async function isolatePackaging(blob, options = {}) {
  try {
    const result = await modelCutout(blob, options);
    if (result) return result;
  } catch (error) {
    console.warn('Local model unavailable; trying color segmentation.', error);
  }
  const bitmap = await createImageBitmap(blob);
  try {
    const scale = Math.min(1, 192 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const region = autoSegment(ctx.getImageData(0, 0, canvas.width, canvas.height));
    if (!region) return null;
    const alpha = document.createElement('canvas'); alpha.width = region.width; alpha.height = region.height;
    const alphaCtx = alpha.getContext('2d'); const pixels = alphaCtx.createImageData(region.width, region.height);
    region.mask.forEach((v, i) => { pixels.data[i * 4 + 3] = v * 255; }); alphaCtx.putImageData(pixels, 0, 0);
    const [l, t, r, b] = region.bounds;
    const x = Math.floor(l * bitmap.width), y = Math.floor(t * bitmap.height);
    const output = document.createElement('canvas');
    output.width = Math.max(1, Math.ceil(r * bitmap.width) - x);
    output.height = Math.max(1, Math.ceil(b * bitmap.height) - y);
    const out = output.getContext('2d'); out.drawImage(bitmap, -x, -y);
    out.globalCompositeOperation = 'destination-in'; out.drawImage(alpha, -x, -y, bitmap.width, bitmap.height);
    options.onBounds?.([x / bitmap.width, y / bitmap.height, (x + output.width) / bitmap.width, (y + output.height) / bitmap.height], 'color-prior');
    return await new Promise(resolve => output.toBlob(resolve, 'image/png'));
  } finally { bitmap.close(); }
}

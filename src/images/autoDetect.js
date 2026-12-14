// NanoDet-m-plus COCO model, Apache-2.0. See NANODET-MODEL.txt.
let detectorPromise;
async function detector() {
  if (!detectorPromise) detectorPromise = Promise.all([
    import('onnxruntime-web/wasm'), import('./nanodet.onnx?url'),
    import('../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url'),
  ]).then(async ([ort, model, wasm]) => {
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.wasmPaths = { wasm: wasm.default };
    return { ort, session: await ort.InferenceSession.create(model.default, { executionProviders: ['wasm'] }) };
  }).catch(error => { detectorPromise = null; throw error; });
  return detectorPromise;
}

function overlap(a, b) {
  const intersection = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  return intersection / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - intersection);
}

export async function detectObjects(bitmap) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 416;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0, 416, 416);
  const pixels = ctx.getImageData(0, 0, 416, 416).data;
  const plane = 416 * 416, input = new Float32Array(plane * 3);
  const mean = [103.53, 116.28, 123.675], std = [57.375, 57.12, 58.395];
  for (let i = 0; i < plane; i++) for (let c = 0; c < 3; c++) input[c * plane + i] = (pixels[i * 4 + 2 - c] - mean[c]) / std[c];
  const { ort, session } = await detector();
  const outputs = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, 416, 416]) });
  const candidates = [];
  for (let level = 0; level < 3; level++) {
    const stride = [8, 16, 32][level], n = 416 / stride;
    const cls = outputs[['792', '814', '836'][level]].data, reg = outputs[['795', '817', '839'][level]].data;
    for (let i = 0; i < n * n; i++) {
      let score = 0, id = -1;
      for (let c = 0; c < 80; c++) if (cls[i * 80 + c] > score) { score = cls[i * 80 + c]; id = c; }
      if (score < .3) continue;
      const d = [];
      for (let side = 0; side < 4; side++) {
        let sum = 0, weighted = 0;
        for (let k = 0; k < 8; k++) { const v = Math.exp(reg[i * 32 + side * 8 + k]); sum += v; weighted += v * k; }
        d.push(weighted / sum * stride);
      }
      const x = i % n * stride + (stride - 1) / 2, y = Math.floor(i / n) * stride + (stride - 1) / 2;
      candidates.push({ id, score, box: [Math.max(0, x - d[0]) / 416, Math.max(0, y - d[1]) / 416, Math.min(416, x + d[2]) / 416, Math.min(416, y + d[3]) / 416] });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  const results = [];
  for (const candidate of candidates) {
    if (!results.some(other => candidate.id === other.id && overlap(candidate.box, other.box) > .5)) results.push(candidate);
  }
  return results;
}

// Rectangular constraints are applied only for multiple separated bottle detections
// or a confidently detected bowl distinct from the central subject.
export function refineMask(alpha, detections, width = 320, height = 320, point) {
  const bottles = detections.filter(item => item.id === 39 && item.score >= .35);
  const target = point
    ? bottles.filter(({ box: [l, t, r, b] }) => point.x >= l && point.x <= r && point.y >= t && point.y <= b)
      .sort((a, b) => Math.abs(a.box[0] + a.box[2] - 2 * point.x) - Math.abs(b.box[0] + b.box[2] - 2 * point.x))[0]
    : bottles.find(item => item.score >= .5);
  const neighbors = target ? bottles.filter(item => item !== target && overlap(item.box, target.box) < .4) : [];
  if (neighbors.length) {
    const [l, t, r, b] = target.box;
    const center = (l + r) / 2;
    // A partial detection may cover only the label or shoulder. Constrain
    // adjacent bottles laterally and let the saliency mask find the base.
    const top = t - (b - t) * .25, bottom = b + (b - t) * .3;
    let left = l - .02, right = r + .02;
    // Recover the cap, but avoid padding sideways into a neighboring bottle.
    for (const { box: [nl, nt, nr, nb] } of neighbors) {
      const verticalOverlap = Math.min(b, nb) - Math.max(t, nt);
      if (verticalOverlap < .55 * Math.min(b - t, nb - nt)) continue;
      const nextCenter = (nl + nr) / 2;
      if (nextCenter < center) left = Math.max(left, Math.min(l, (l + nr) / 2));
      if (nextCenter > center) right = Math.min(right, Math.max(r, (r + nl) / 2));
    }
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      if (x / width < left || x / width > right || y / height < top || y / height > bottom) alpha[y * width + x] = 0;
    }
    return 'u2netp+nanodet-bottle';
  }
  const bowl = detections.find(item => item.id === 45 && item.score >= .6);
  if (bowl) {
    const [l, t, r, b] = bowl.box;
    // A central bowl can itself be the subject; only remove an off-centre one.
    if ((l + r) / 2 < .42 || (l + r) / 2 > .58 || (t + b) / 2 < .3 || (t + b) / 2 > .7) {
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        if (x / width >= l && x / width <= r && y / height >= t && y / height <= b) alpha[y * width + x] = 0;
      }
      return 'u2netp+nanodet-bowl';
    }
  }
  return 'u2netp';
}

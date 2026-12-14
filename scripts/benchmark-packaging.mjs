import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const fixtures = new URL('../tests/fixtures/packaging/', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('manifest.json', fixtures), 'utf8'));
const checksums = (await readFile(new URL('SHA256SUMS', fixtures), 'utf8')).trim().split('\n');
if (manifest.fixtures.length !== 12 || checksums.length !== 12) {
  throw new Error('The acceptance set must contain 12 frozen photographs');
}
for (const [index, item] of manifest.fixtures.entries()) {
  const bytes = await readFile(new URL(item.image, fixtures));
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  if (checksums[index] !== sha256 + '  ' + item.image) throw new Error('Fixture changed: ' + item.image);
}

const output = resolve(process.env.GOMI_BENCHMARK_DIR || 'test-results/packaging-benchmark');
const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:5173';
const origin = new URL(baseURL).origin;
await mkdir(output, { recursive: true });

const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' });
try {
  const context = await browser.newContext({
    viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true,
  });
  const row = [];
  const page = await context.newPage();
  await page.addInitScript(() => {
    document.addEventListener('change', event => {
      if (!event.target.matches('input[type=file]') || !event.target.files.length) return;
      const start = performance.now();
      window.packagingMeasure = new Promise(resolve => {
        const observer = new MutationObserver(() => {
          const card = document.querySelector('.floating-stage[data-ready="true"]');
          const editor = document.querySelector('.select-page');
          if (!card && !editor) return;
          observer.disconnect();
          clearTimeout(timeout);
          requestAnimationFrame(() => requestAnimationFrame(() => {
            resolve({ ready: Boolean(card), durationMs: Math.round(performance.now() - start) });
          }));
        });
        observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true });
        const timeout = setTimeout(() => { observer.disconnect(); resolve({ ready: false, timeout: true }); }, 15000);
      });
    }, { capture: true });
  });
  await page.goto(baseURL);
  const requests = [];
  page.on('request', request => {
    if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== origin) requests.push(request.url());
  });
  for (const [index, fixture] of manifest.fixtures.entries()) {
    const capture = page.locator('input[type=file]');
    await capture.setInputFiles(fileURLToPath(new URL(fixture.image, fixtures)));
    const measured = await page.evaluate(() => window.packagingMeasure);
    const compare = measured.ready ? await page.evaluate(async outline => {
      const card = document.querySelector('main[data-method]');
      const image = card.querySelector('.floating-print__object');
      const preview = card.querySelector('.floating-print__still');
      const dataURL = await fetch(preview.src).then(async response => {
        const blob = await response.blob();
        return new Promise(resolve => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.readAsDataURL(blob);
        });
      });

      const bounds = card.dataset.sourceBounds?.split(',').map(Number);
      if (!bounds) return { method: card.dataset.separator || 'auto', dataURL };
      const canvas = document.createElement('canvas');
      canvas.width = 400;
      canvas.height = 400;
      const ctx = canvas.getContext('2d');
      const [l, t, r, b] = bounds;
      ctx.drawImage(image, l * 400, t * 400, (r - l) * 400, (b - t) * 400);
      const predicted = ctx.getImageData(0, 0, 400, 400).data;
      ctx.clearRect(0, 0, 400, 400);
      ctx.beginPath();
      for (const [x, y] of outline) ctx.lineTo(x * 400, y * 400);
      ctx.closePath();
      ctx.fill();
      const expected = ctx.getImageData(0, 0, 400, 400).data;
      let overlap = 0, reference = 0, selected = 0;
      for (let i = 3; i < predicted.length; i += 4) {
        const automatic = predicted[i] > 127;
        const annotated = expected[i] > 127;
        overlap += automatic && annotated;
        reference += annotated;
        selected += automatic;
      }
      const round = value => Math.round(value * 1000) / 1000;
      return {
        method: card.dataset.separator || 'auto', dataURL,
        iou: round(overlap / (reference + selected - overlap)),
        coverage: round(overlap / reference),
        precision: round(overlap / selected),
      };
    }, fixture.outline) : { method: measured.timeout ? 'timeout' : 'editor' };

    const { dataURL, ...metrics } = compare;
    const id = String(index + 1).padStart(2, '0');
    const screenshot = id + '-viewport.png';
    await page.screenshot({ path: resolve(output, screenshot) });
    if (dataURL) await writeFile(resolve(output, id + '-card.png'), Buffer.from(dataURL.split(',')[1], 'base64'));
    const item = {
      image: fixture.image, target: fixture.target, cold: index === 0,
      ...measured, ...metrics, screenshot,
    };
    row.push(item);
    console.log(JSON.stringify(item));
    if (measured.timeout) await page.goto(baseURL);
    else await page.getByRole('button', {
      name: measured.ready ? 'Choose another photo' : 'Back to camera', exact: true,
    }).click();
  }

  await writeFile(resolve(output, 'results.json'), JSON.stringify({
    browser: browser.version(), viewport: [393, 852], baseURL, externalRequests: requests, rows: row,
  }, null, 2) + '\n');
} finally {
  await browser.close();
}

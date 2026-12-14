import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const dir = new URL('../fixtures/packaging/', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('manifest.json', dir), 'utf8'));
const stage = page => page.locator('.floating-stage[data-ready="true"]');
const fixture = name => manifest.fixtures.find(item => item.image === name);

async function pick(page, item) {
  await page.locator('input[type=file]').setInputFiles(fileURLToPath(new URL(item.image, dir)));
  await expect(stage(page).or(page.getByRole('button', { name: 'Trace edges' }))).toBeVisible();
}

async function trace(page, item) {
  const adjust = page.getByRole('button', { name: 'Adjust outline' });
  if (await adjust.isVisible()) await adjust.click();
  await page.getByRole('button', { name: 'Trace edges' }).click();
  const surface = page.getByRole('button', { name: 'Select on the photo' });
  const box = await surface.boundingBox();
  for (const [x, y] of item.outline) {
    await surface.click({ position: { x: x * box.width, y: y * box.height } });
  }
  await page.getByRole('button', { name: 'Make card', exact: true }).click();
  await expect(stage(page)).toBeVisible();
}

async function assertSwipe(page, cdp, evidence) {
  const surface = stage(page);
  await surface.scrollIntoViewIfNeeded();
  const rect = await surface.boundingBox();
  const print = surface.locator('.floating-print');
  const glint = print.locator('.floating-print__glint');
  const object = print.locator('.floating-print__object');
  const board = print.locator('.floating-print__board');
  const css = (target, key) => target.evaluate((el, key) => getComputedStyle(el)[key], key);
  async function touch(type, x, y) {
    const touchPoints = type === 'touchEnd' ? [] : [{
      x: Math.round(rect.x + rect.width * x), y: Math.round(rect.y + rect.height * y),
    }];
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    if (evidence) await page.waitForTimeout(42);
  }
  await expect(glint).toHaveCSS('opacity', '0');
  if (evidence) await page.screenshot({ path: evidence + '-rest.png' });
  await touch('touchStart', .18, .46);
  await expect(print).not.toHaveAttribute('data-tilt');
  for (let step = 1; step <= 7; step++) await touch('touchMove', .18 + step * .045, .46 - step * .018);
  await expect(print).toHaveAttribute('data-tilt', 'on');
  const startGlint = await css(glint, 'backgroundPosition');
  for (let step = 1; step <= 9; step++) await touch('touchMove', .495 + step * .043, .334 + step * .01);
  await expect(glint).toHaveCSS('opacity', '0.8');
  await expect.poll(() => css(glint, 'backgroundPosition')).not.toBe(startGlint);
  await expect.poll(() => css(print, 'transform')).toContain('matrix3d');
  await expect.poll(() => css(object, 'transform')).not.toBe('matrix(1, 0, 0, 1, 0, 0)');
  await expect.poll(() => css(board, 'transform')).not.toBe('none');
  if (evidence) await page.screenshot({ path: evidence + '-swipe.png' });
  await touch('touchEnd');
  await expect(print).not.toHaveAttribute('data-tilt');
  await expect(print).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)');
  await expect(object).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)');
  await expect(board).toHaveCSS('transform', 'none');
  await expect(glint).toHaveCSS('opacity', '0');

  await page.evaluate(() => window.scrollTo(0, 0));
  const visibleTop = await surface.boundingBox();
  const x = visibleTop.x + visibleTop.width * .5;
  const y = visibleTop.y + visibleTop.height * .77;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let step = 1; step <= 8; step++) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove', touchPoints: [{ x, y: y - 18 * step }],
    });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  return page.evaluate(() => scrollY);
}

test.use({ isMobile: true, hasTouch: true });

test('collect different real wrappers, reload, swipe with touch and export a PNG', async ({ page, context }, testInfo) => {
  const requests = [];
  page.on('request', request => {
    if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== new URL(testInfo.project.use.baseURL).origin) {
      requests.push(request.url());
    }
  });
  await page.addInitScript(() => {
    // This capture marker shows the actual touchscreen coordinates in the recording.
    if (!/\brecording\b/.test(location.search)) return;
    const show = event => {
      if (event.pointerType !== 'touch') return;
      let dot = document.querySelector('#capture-touch');
      if (!dot) {
        dot = document.createElement('div');
        dot.id = 'capture-touch';
        dot.style.cssText = 'position:fixed;z-index:9999;width:25px;height:25px;border:2px solid white;border-radius:50%;background:#12181899;box-shadow:0 0 0 1px #152e32;pointer-events:none;translate:-50% -50%';
        document.body.append(dot);
      }
      Object.assign(dot.style, { left: event.clientX + 'px', top: event.clientY + 'px', display: 'block' });
    };
    addEventListener('pointerdown', show);
    addEventListener('pointermove', show);
    for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => {
      document.querySelector('#capture-touch')?.remove();
    });
  });
  const evidence = process.env.GOMI_EVIDENCE_DIR;
  await page.goto(evidence ? '/?recording' : '/');
  const pair = [fixture('green-cola.jpg'), fixture('local-cola.jpg')];
  const cdp = await context.newCDPSession(page);
  for (const [index, item] of pair.entries()) {
    await pick(page, item);
    if (index) await trace(page, item);
    else await expect(page.locator('main')).toHaveAttribute('data-method', 'auto');
    await page.getByRole('textbox', { name: 'Name your find' }).fill(item.target);
    await expect(page.getByAltText('Collection card for ' + item.target)).toBeVisible();
    if (!index) {
      const scrolled = await assertSwipe(page, cdp, evidence && evidence + '/touch');
      expect(scrolled).toBeGreaterThan(10);
    }
    await page.getByRole('button', { name: 'Add to album' }).click();
    await expect(page.getByRole('button', { name: 'Added to album' })).toBeDisabled();
    await page.getByRole('button', { name: index ? 'My album' : 'Choose another photo' }).click();
  }
  await page.reload();
  for (const [index, item] of pair.entries()) {
    await page.getByRole('button', { name: item.target }).click();
    await expect(stage(page)).toBeVisible();
    await assertSwipe(page, cdp);
    const download = page.waitForEvent('download');
    await page.getByRole('link', { name: 'Save PNG' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('gomi-gacha-card.png');
    const bytes = await readFile(await file.path());
    expect(bytes.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    expect([bytes.readUint32BE(16), bytes.readUint32BE(20)]).toEqual([960, 1200]);
    if (evidence) await file.saveAs(evidence + '/sample-card-' + (index + 1) + '.png');
    await page.getByRole('button', { name: 'My album', exact: true }).click();
  }
  expect(requests).toEqual([]);
});

test('failed automatic isolation can use the entire photo', async ({ page }) => {
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'same.svg', mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="50" height="60"><rect width="50" height="60" fill="tan"/></svg>'),
  });
  await expect(page.getByText(/No clear outline/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Make card' })).toBeDisabled();
  await page.getByRole('button', { name: 'Whole photo' }).click();
  await page.getByRole('button', { name: 'Make card' }).click();
  await expect(stage(page)).toBeVisible();
  await expect(page.locator('main')).toHaveAttribute('data-method', 'whole');
});

test('an automatically displayed card can be corrected with one tap', async ({ page }) => {
  await page.goto('/');
  const wrapper = '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="#2e4433"/><rect x="97" y="14" width="137" height="170" fill="#e75c38"/><rect x="123" y="60" width="68" height="34" fill="white"/><rect x="11" y="46" width="58" height="100" fill="#e75c38"/></svg>';
  await page.locator('input[type=file]').setInputFiles({
    name: 'wrappers.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(wrapper),
  });
  await expect(stage(page)).toBeVisible();
  await expect(page.locator('main')).toHaveAttribute('data-method', 'auto');
  await page.getByRole('button', { name: 'Adjust outline' }).click();
  const surface = page.getByRole('button', { name: 'Select on the photo' });
  const box = await surface.boundingBox();
  await surface.click({ position: { x: box.width * .13, y: box.height * .5 } });
  await page.getByRole('button', { name: 'Make card' }).click();
  await expect(stage(page)).toBeVisible();
  await expect(page.locator('main')).toHaveAttribute('data-method', 'tap');
  const width = await page.locator('.floating-print__object').evaluate(img => img.naturalWidth);
  expect(width).toBeGreaterThan(54);
  expect(width).toBeLessThan(65);
});

test('the last of two rapid file selections wins', async ({ page }) => {
  await page.goto('/');
  const picker = page.locator('input[type=file]');
  const buffers = await Promise.all(['green-cola.jpg', 'off-twix.jpg'].map(async name => {
    const bytes = await readFile(new URL(name, dir));
    return { name, data: bytes.toString('base64') };
  }));
  await picker.evaluate((input, buffers) => {
    for (const { name, data } of buffers) {
      const bytes = Uint8Array.from(atob(data), char => char.charCodeAt(0));
      const transfer = new DataTransfer();
      transfer.items.add(new File([bytes], name, { type: 'image/jpeg' }));
      input.files = transfer.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }, buffers);
  await expect(stage(page)).toBeVisible();
  const image = stage(page).locator('.floating-print__object');
  expect(await image.evaluate(el => el.naturalWidth / el.naturalHeight)).toBeGreaterThan(2);
});

test('tap switches from the left Mission bottle to its neighbour', async ({ page }, testInfo) => {
  await page.goto('/');
  await pick(page, fixture('mission-cola.jpg'));
  await page.getByRole('button', { name: 'Adjust outline' }).click();
  const photo = page.getByRole('button', { name: 'Select on the photo' });
  const box = await photo.boundingBox();
  await photo.tap({ position: { x: box.width * .64, y: box.height * .35 } });
  const confirm = page.getByRole('button', { name: 'Make card' });
  await expect(confirm).toBeEnabled();
  const alpha = await photo.locator('canvas').evaluate(canvas => {
    const ctx = canvas.getContext('2d');
    return [[.30, .35], [.64, .35], [.64, .91]].map(([x, y]) =>
      ctx.getImageData(x * canvas.width, y * canvas.height, 1, 1).data[3]);
  });
  expect(alpha[0]).toBeGreaterThan(120);
  expect(alpha[1]).toBeLessThan(50);
  expect(alpha[2]).toBeLessThan(50);
  await confirm.click();
  await expect(stage(page)).toBeVisible();
  await expect(page.locator('main')).toHaveAttribute('data-method', 'tap');
  await page.screenshot({ path: testInfo.outputPath('right-bottle.png') });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const rect = await stage(page).boundingBox();
  await page.mouse.move(rect.x + 40, rect.y + 100);
  await page.mouse.down();
  await page.mouse.move(rect.x + 220, rect.y + 100, { steps: 8 });
  await expect(page.locator('.floating-print')).not.toHaveAttribute('data-tilt');
  await page.mouse.up();
});

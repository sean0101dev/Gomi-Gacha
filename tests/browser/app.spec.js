import { test, expect } from '@playwright/test';

async function stubAnalyzeRequest(page) {
  const requests = [];
  await page.route('**/api/v1/analyze', async route => {
    requests.push(route.request().postDataBuffer());
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({
      municipality: 'Nakano City, Tokyo', catalog_version: 'browser-test', item_number: 1,
      items: [{ id: 'item-1', status: 'identified', name: 'Integration PET bottle',
        sorting_category: 'PET bottle collection', preparation: ['Remove the label and cap.'],
        identification_confidence: 0.91, bbox: [0.1, 0.1, 0.6, 0.9] }],
    }) });
  });
  return requests;
}

// Host integration complements the unchanged patterned-pixel component coverage.
test('App uses the exact camera JPEG for results, releases tracks, and can take another photo', async ({ page }) => {
  const errors = [];
  const requests = await stubAnalyzeRequest(page);
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    const getMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async options => {
      const stream = await getMedia(options);
      window.cameraTracks = stream.getTracks();
      return stream;
    };
    const createURL = URL.createObjectURL.bind(URL);
    window.cameraBlobs = [];
    URL.createObjectURL = blob => {
      window.cameraBlobs.push(blob);
      return createURL(blob);
    };
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Open camera', exact: true }).click();
  await expect(page.getByRole('img', { name: 'Square crop guide' })).toBeVisible();
  await page.getByRole('button', { name: 'Take photo', exact: true }).click();
  await expect(page.getByAltText('Captured items for this scan')).toBeVisible();
  await page.getByRole('button', { name: 'Scan', exact: true }).click();
  const photo = page.getByAltText('Your photo with the detected items outlined');
  await expect(photo).toBeVisible();
  const result = await photo.evaluate(async img => {
    await img.decode();
    const previewBlob = await fetch(img.src).then(r => r.blob());
    const blobs = window.cameraBlobs;
    const preview = new Uint8Array(await previewBlob.arrayBuffer());
    const original = new Uint8Array(await blobs[0].arrayBuffer());
    return {
      sameBlob: blobs.length === 2 && blobs[0] === blobs[1],
      sameBytes: preview.length === original.length && preview.every((v, i) => v === original[i]),
      width: img.naturalWidth, height: img.naturalHeight, type: previewBlob.type,
      stopped: window.cameraTracks.every(track => track.readyState === 'ended'),
    };
  });
  expect(result).toMatchObject({ sameBlob: true, sameBytes: true, stopped: true, type: 'image/jpeg', height: result.width });
  expect(result.width).toBeGreaterThan(0);
  expect(result.width).toBeLessThanOrEqual(1024);
  await expect(page.getByText('1 item found')).toBeVisible();
  expect(requests).toHaveLength(1);
  expect(requests[0].toString('latin1')).toContain('name="region_id"');
  expect(requests[0].toString('latin1')).toContain('JP-131148');
  await page.getByRole('button', { name: 'New photo', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Open camera', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Open camera', exact: true }).click();
  await expect(page.getByRole('img', { name: 'Square crop guide' })).toBeVisible();
  expect(errors).toEqual([]);
});

for (const scenario of ['empty', 'error']) {
  test(`sample ${scenario} state can return to capture`, async ({ page }) => {
    await page.goto(`/?mock=${scenario}`);
    await page.getByRole('button', { name: 'Try with a sample photo' }).click();
    await expect(page.getByText(scenario === 'empty' ? 'No items found' : 'Something went wrong', { exact: true })).toBeVisible();
    if (scenario === 'error') {
      await page.getByRole('button', { name: 'Try again', exact: true }).click();
      await expect(page.getByText('Looking for trash…')).toBeVisible();
      await expect(page.getByText('Something went wrong', { exact: true })).toBeVisible();
    }
    await page.getByRole('button', { name: 'Take another photo' }).click();
    await expect(page.getByRole('button', { name: 'Open camera', exact: true })).toBeVisible();
  });
}

test('narrow screen, reduced motion, language and rapid item selection remain usable', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('button', { name: 'Try with a sample photo' }).click();
  await expect(page.getByText('4 items found')).toBeVisible();
  const box = page.getByRole('button', { name: '4. Pizza box', exact: true });
  await box.click();
  const header = page.locator('.item-card__heading button').last();
  await expect(header).toHaveAttribute('aria-expanded', 'true');
  await header.click();
  await header.click();
  await header.click();
  await expect(header).toHaveAttribute('aria-expanded', 'false');
  const details = page.locator(`#${await header.getAttribute('aria-controls')}`);
  await expect(details).toHaveAttribute('aria-hidden', 'true');
  await expect(details).toHaveAttribute('inert', '');
  await header.click();
  await expect(details).toHaveAttribute('aria-hidden', 'false');
  await page.getByRole('button', { name: '日本語', exact: true }).click();
  await expect(page.getByText('4件見つかりました')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.setViewportSize({ width: 740, height: 430 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('file input recovers from an unreadable image and submits a valid photo', async ({ page }) => {
  await stubAnalyzeRequest(page);
  await page.goto('/');
  const input = page.locator('input[type=file]');
  await input.setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
  await expect(page.getByRole('alert')).toContainText('Try another photo');
  await expect(input).toBeEnabled();
  await input.setInputFiles('src/assets/sample-trash.svg');
  await expect(page.getByAltText('Your photo with the detected items outlined')).toBeVisible();
  await expect(page.getByText('1 item found')).toBeVisible();
});

test('denied camera leaves upload available and supports a retry', async ({ page }) => {
  await page.addInitScript(() => {
    const getMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    let deny = true;
    navigator.mediaDevices.getUserMedia = options => {
      if (deny) { deny = false; return Promise.reject(new DOMException('Denied for test', 'NotAllowedError')); }
      return getMedia(options);
    };
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Open camera', exact: true }).click();
  await expect(page.getByText('Camera unavailable', { exact: true })).toBeVisible();
  await expect(page.locator('input[type=file]')).toBeEnabled();
  await page.getByRole('button', { name: 'Try camera again' }).click();
  await expect(page.getByRole('img', { name: 'Square crop guide' })).toBeVisible();
});

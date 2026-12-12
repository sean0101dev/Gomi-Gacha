import { test, expect } from '@playwright/test';

test('mobile viewport captures an actual synthetic video frame and can retake', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Open camera', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Take photo', exact: true })).toBeVisible();
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'Take photo', exact: true }).click();
  const photo = page.getByAltText('Captured items for this scan');
  await expect(photo).toBeVisible();
  const first = await photo.getAttribute('src');
  const captured = await photo.evaluate(async img => {
    await img.decode();
    const blob = await fetch(img.src).then(r => r.blob());
    return { width: img.naturalWidth, height: img.naturalHeight, size: blob.size, type: blob.type };
  });
  expect(captured).toMatchObject({ height: captured.width, type: 'image/jpeg' });
  expect(captured.width).toBeGreaterThanOrEqual(383);
  expect(captured.width).toBeLessThanOrEqual(384);
  expect(captured.size).toBeGreaterThan(0);
  await page.waitForTimeout(300);
  expect(await photo.getAttribute('src')).toBe(first);
  expect(await page.locator('video').evaluate(video => video.srcObject)).toBeNull();
  await expect(page.getByText('Check your photo. Retake it if needed, or tap Scan to identify the items.')).toBeVisible();
  await page.screenshot({ path: '/private/tmp/binsense-camera-captured.png', fullPage: true });
  await page.getByRole('button', { name: 'Retake' }).click();
  await page.getByRole('button', { name: 'Take photo', exact: true }).click();
  await expect(photo).toBeVisible();
  expect(await photo.getAttribute('src')).not.toBe(first);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  // Only Scan hands the photo off: it opens the results page.
  await page.getByRole('button', { name: 'Scan', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'What’s in your photo' })).toBeVisible();
  expect(errors).toEqual([]);
});

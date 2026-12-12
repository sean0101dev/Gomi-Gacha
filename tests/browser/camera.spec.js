import { test, expect } from '@playwright/test';

test('mobile viewport captures an actual synthetic video frame and can retake', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  // Exercise the camera's public API independently of the host's results navigation.
  await page.evaluate(async () => {
    const { default: React } = await import('/node_modules/.vite/deps/react.js');
    const { default: ReactDOM } = await import('/node_modules/.vite/deps/react-dom_client.js');
    const { CameraCapture } = await import('/src/camera/CameraCapture.jsx');
    document.getElementById('root').style.display = 'none';
    const host = document.createElement('main'); document.body.append(host);
    host.style.cssText = 'max-width: 500px; margin:auto; padding:20px';
    ReactDOM.createRoot(host).render(React.createElement(CameraCapture));
  });
  await page.getByRole('button', { name: 'Open camera', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Scan', exact: true })).toBeVisible();
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'Scan', exact: true }).click();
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
  expect(await page.locator('video').last().evaluate(video => video.srcObject)).toBeNull();
  await expect(page.getByText('Photo captured. Recognition is not connected yet.')).toBeVisible();
  await page.screenshot({ path: '/private/tmp/binsense-camera-captured.png', fullPage: true });
  await page.getByRole('button', { name: 'Scan again' }).click();
  await page.getByRole('button', { name: 'Scan', exact: true }).click();
  await expect(photo).toBeVisible();
  expect(await photo.getAttribute('src')).not.toBe(first);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

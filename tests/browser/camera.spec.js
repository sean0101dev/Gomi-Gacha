import { test, expect } from '@playwright/test';

test('one shutter press uses the guide crop, releases the stream and opens a card', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 480;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#345962';
      ctx.fillRect(0, 0, 640, 480);
      ctx.fillStyle = '#f48e30';
      ctx.fillRect(220, 102, 200, 276);
      ctx.fillStyle = '#281914';
      ctx.font = 'bold 60px sans-serif';
      ctx.fillText('ZOOM', 225, 250);
      window.cameraTracks = canvas.captureStream(10).getTracks();
      return new MediaStream(window.cameraTracks);
    };
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Open camera', exact: true }).click();
  const shutter = page.getByRole('button', { name: 'Take photo', exact: true });
  await expect(shutter).toBeEnabled();
  await shutter.click();
  await expect(page.locator('.floating-stage[data-ready="true"]')).toBeVisible();
  await expect(page.locator('main')).toHaveAttribute('data-method', 'auto');
  await expect(page.getByRole('link', { name: 'Save PNG' })).toBeVisible();
  expect(await page.evaluate(() => window.cameraTracks.map(track => track.readyState))).toEqual(['ended']);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

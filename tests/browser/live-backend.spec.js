import { test, expect } from '@playwright/test';

test.skip(process.env.LIVE_BACKEND !== '1', 'Set LIVE_BACKEND=1 to test the real backend.');

test('upload reaches the real backend and renders its unmocked response', async ({ page }) => {
  test.setTimeout(120000);
  const healthResponse = await page.request.get('http://192.168.1.101:8011/health');
  expect(healthResponse.ok()).toBe(true);
  const health = await healthResponse.json();
  expect(health).toMatchObject({ status: 'ok', mock_mode: false, data_source: 'postgres', items_count: 942 });

  await page.goto('/');
  const analyzeResponse = page.waitForResponse(response => response.url().includes('/api/v1/analyze') && response.request().method() === 'POST', { timeout: 90000 });
  await page.locator('input[type=file]').setInputFiles('src/assets/sample-trash.svg');
  const response = await analyzeResponse;
  const payload = await response.json();
  console.log('Live backend response:', JSON.stringify(payload));
  await test.info().attach('live-analyze-response', { body: JSON.stringify(payload, null, 2), contentType: 'application/json' });
  expect(response.status()).toBe(200);
  expect(Array.isArray(payload.items)).toBe(true);
  expect(payload.item_number).toBe(payload.items.length);
  expect(payload.catalog_version).toBe(health.catalog_version);
  expect(payload.items.every(item => item.bbox === null || item.bbox.length === 4)).toBe(true);
  await expect(page.locator('.notice')).toHaveCount(0);
  if (payload.items.length === 0) await expect(page.getByText('No items found')).toBeVisible();
  else await expect(page.getByText(payload.items.length === 1 ? '1 item found' : `${payload.items.length} items found`)).toBeVisible();
  const conditional = payload.items.find(item => item.status === 'conditional' && item.outcomes?.length);
  if (conditional) {
    const card = page.locator('.item-card').filter({ hasText: conditional.name }).first();
    if (await card.locator('h3 button').getAttribute('aria-expanded') === 'false') await card.locator('h3 button').click();
    await expect(card.locator('.chip').filter({ hasText: 'Depends on condition' })).toBeVisible();
    for (const outcome of conditional.outcomes) await expect(card.locator('.alternatives').getByText(outcome.condition, { exact: true })).toBeVisible();
    expect(await card.locator('.alternatives__pct').allTextContents()).not.toContain('0%');
  }
});

import { expect, test } from '@playwright/test';

test('loads the MyTexture app shell', async ({ page }) => {
  const navigation = await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.home-shell')).toBeVisible({ timeout: 8_000 });
  await expect(page).toHaveTitle('MyTexture');

  const timings = await page.evaluate(() => {
    const timing = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    return { domReadyMs: timing?.domContentLoadedEventEnd ?? 0, shellVisibleMs: performance.now() };
  });
  expect(navigation?.ok()).toBeTruthy();
  expect(timings.domReadyMs).toBeGreaterThan(0);
  expect(timings.domReadyMs).toBeLessThan(8_000);
  expect(timings.shellVisibleMs).toBeLessThan(8_000);
});

test('keeps the page within common phone, tablet, and desktop widths', async ({ page }) => {
  await page.goto('/');

  for (const viewport of [
    { width: 375, height: 812 },
    { width: 768, height: 1024 },
    { width: 1366, height: 768 },
  ]) {
    await page.setViewportSize(viewport);
    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      content: document.documentElement.scrollWidth,
    }));
    expect(dimensions.content, `horizontal overflow at ${viewport.width}px`).toBeLessThanOrEqual(dimensions.viewport + 1);
  }
});

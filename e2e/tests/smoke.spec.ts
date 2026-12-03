import { expect, test } from '@playwright/test';
import { describeE2EHttpFailure } from '../utils/e2e-http-failures';
import { getSpaUrl } from '../utils/e2e-urls';

// On BrowserStack (playwright.browserstack.config.ts) each project is named
// after its platform: "…-browserstack" on desktops, "…-browserstack-mobile" on
// real devices, "safari-…-browserstack-mobile" on real iOS. What those devices
// cannot do through Playwright is skipped there and nowhere else.
const NO_SECOND_CONTEXT = "BrowserStack's real devices do not support a second browser context.";
const NO_REQUEST_API = "Playwright's request API does not reach the runner from BrowserStack's real iOS devices.";
const onBrowserStack = (project: string) => project.includes('-browserstack');
const onRealDevice = (project: string) => project.endsWith('-browserstack-mobile');
const onRealIOS = (project: string) => onRealDevice(project) && project.startsWith('safari-');

test.describe('SPA Smoke Tests', () => {
  test('shell loads and renders the login page when unauthenticated', async ({ browser }, testInfo) => {
    test.skip(onRealDevice(testInfo.project.name), NO_SECOND_CONTEXT);
    // Use a fresh context (no stored auth) to verify login page renders
    const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const page = await ctx.newPage();

    await page.goto(getSpaUrl('login'));
    await expect(page.locator('input[name="username"], input[type="text"]').first()).toBeVisible({ timeout: 30_000 });
    await ctx.close();
  });

  test('authenticated user reaches the home page', async ({ page }) => {
    await page.goto('home');

    // The home page should render without crashing — check for the main content area
    await expect(page.locator('main, [data-testid="home-page"]')).toBeVisible({ timeout: 30_000 });

    // Should NOT be redirected back to login
    await expect(page).not.toHaveURL(/\/login/);
  });

  test('importmap is served and contains expected modules', async ({ page }, testInfo) => {
    test.skip(onRealIOS(testInfo.project.name), NO_REQUEST_API);
    const res = await page.request.get(getSpaUrl('importmap.json'));
    expect(res.ok()).toBeTruthy();

    const importmap = await res.json();
    expect(importmap).toHaveProperty('imports');
    expect(Object.keys(importmap.imports).length).toBeGreaterThan(0);
  });

  test('routes registry is served', async ({ page }, testInfo) => {
    test.skip(onRealIOS(testInfo.project.name), NO_REQUEST_API);
    const res = await page.request.get(getSpaUrl('routes.registry.json'));
    expect(res.ok()).toBeTruthy();

    const routes = await res.json();
    expect(Object.keys(routes).length).toBeGreaterThan(0);
  });

  test('no console errors on home page load', async ({ page }, testInfo) => {
    const errors: string[] = [];
    const httpFailures: Array<NonNullable<ReturnType<typeof describeE2EHttpFailure>>> = [];
    page.on('response', (response) => {
      const failure = describeE2EHttpFailure(response);
      if (failure) httpFailures.push(failure);
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        errors.push(msg.text());
      }
    });

    await page.goto('home');
    await page.waitForLoadState('networkidle');

    // Filter out known noisy errors (e.g. missing favicon, dev warnings)
    const critical = errors.filter(
      (e) =>
        !e.includes('favicon') &&
        !e.includes('DevTools') &&
        !e.includes('third-party') &&
        !e.includes("O3 Core Translations does not provide key 'SIHSALUS'") &&
        // On BrowserStack every bundle crosses the tunnel from the runner, and the
        // framework reports a module slower than 5 s. Elsewhere it stays an error.
        !(onBrowserStack(testInfo.project.name) && e.includes('did not load within 5 seconds')),
    );

    // Preserve the console gate, but do not publish raw messages or response bodies.
    expect(critical.length, `Home console errors; HTTP failures: ${JSON.stringify(httpFailures)}`).toBe(0);
  });

  test('navigation between pages works', async ({ page }) => {
    await page.goto('home');
    await page.waitForLoadState('networkidle');

    // Try navigating to a different SPA route — the app should handle it client-side
    await page.goto('search');
    await expect(page.locator('main, input[type="search"], input[placeholder*="Buscar"]').first()).toBeVisible({
      timeout: 15_000,
    });
  });
});

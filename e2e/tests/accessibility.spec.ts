import { expect, type Page, type Request, test } from '@playwright/test';
import { NO_IOS_COMMAND, onIos } from '../utils/browserstack';

test.use({ storageState: { cookies: [], origins: [] } });

async function gotoLogin(page: Page) {
  await page.goto('./login');
  const username = page.getByRole('textbox', { name: /username|nombre de usuario/i });
  await username.waitFor();
  return username;
}

test.describe('Accessibility checks @accessibility', () => {
  test('Login page has basic semantic structure @accessibility', async ({ page }) => {
    await gotoLogin(page);

    await expect(page.locator('main, [role="main"]').first()).toBeVisible();

    const headingCount = await page.locator('h1, h2, [role="heading"]').count();
    expect(headingCount).toBeGreaterThan(0);

    const interactiveCount = await page.locator('button, input, select, textarea, a[href], [role="button"]').count();
    expect(interactiveCount).toBeGreaterThan(0);
  });

  test('The keyboard reaches the password from the username @accessibility', async ({ page }) => {
    const username = await gotoLogin(page);
    const password = page.locator('form').filter({ has: username }).locator('input[type="password"]');
    await username.focus();

    if (await password.isVisible()) {
      await page.keyboard.press('Tab');
    } else {
      await username.fill('synthetic-user');
      await username.press('Enter');
    }

    await expect(password).toBeFocused();
  });

  test('Language selection keeps focus and persists on reload @accessibility', async ({ page }) => {
    await gotoLogin(page);
    const language = page.getByRole('combobox', { name: /^(select language|seleccionar idioma)$/i });
    const nextLocale = (await language.inputValue()) === 'en' ? 'es' : 'en';

    await language.focus();
    await language.selectOption(nextLocale);
    await expect(language).toBeFocused();
    await expect(page.locator('html')).toHaveAttribute('lang', nextLocale);
    await expect(page.getByRole('heading', { name: nextLocale === 'en' ? 'Log in' : 'Iniciar sesión' })).toBeAttached();

    await page.reload();
    // On BrowserStack's iPhone, reading the value fails at once if the field is not there yet.
    await language.waitFor();

    await expect.poll(() => language.inputValue()).toBe(nextLocale);
    await expect(page.locator('html')).toHaveAttribute('lang', nextLocale);
  });

  test('The partner logo respects reduced motion @accessibility', async ({ page }, testInfo) => {
    test.skip(onIos(testInfo.project.name), NO_IOS_COMMAND);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await gotoLogin(page);
    const logo = page.getByRole('link', { name: 'PUCP' }).locator('img');
    const transform = /\btransform\b/;

    await expect(logo).not.toHaveCSS('transition-property', transform);

    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect(logo).toHaveCSS('transition-property', transform);
  });

  test('Visible login fields have accessible labels @accessibility', async ({ page }, testInfo) => {
    test.skip(onIos(testInfo.project.name), NO_IOS_COMMAND);
    const username = await gotoLogin(page);
    const form = page.locator('form').filter({ has: username });
    const password = form.locator('input[type="password"]');
    if (!(await password.isVisible())) {
      await username.fill('synthetic-user');
      await form.getByRole('button', { name: /^(continue|continuar)\b/i }).click();
    }
    await expect(password).toBeVisible();

    const controls = form.locator('input, select, textarea').filter({ visible: true });
    // Browsers can derive an accessible name from a placeholder, so also require a label association.
    const labeledControls = page.getByLabel(/\S/);
    for (const control of await controls.all()) {
      await expect(control.and(labeledControls)).toHaveAccessibleName(/\S/);
    }
  });

  test('Images must have alt text when present @accessibility', async ({ page }) => {
    await gotoLogin(page);

    const images = page.locator('img');
    const total = await images.count();

    for (let i = 0; i < total; i++) {
      const alt = await images.nth(i).getAttribute('alt');
      expect(alt).not.toBeNull();
    }
  });
});

test.describe('Responsive login artwork', () => {
  test.use({ serviceWorkers: 'block' });

  test('Downloads the default artwork only when the panel is visible', async ({ page }) => {
    const artworkRequests: Request[] = [];
    page.on('request', (request) => {
      if (/\/login\.(avif|png)$/.test(new URL(request.url()).pathname)) {
        artworkRequests.push(request);
      }
    });

    await gotoLogin(page);
    const panel = page.locator('main > [aria-hidden="true"]');
    const compactLayout = await page.evaluate(() => window.matchMedia('(max-width: 48rem)').matches);

    if (compactLayout) {
      await expect(panel).toBeHidden();
      expect(artworkRequests).toHaveLength(0);
    } else {
      await expect(panel).toBeVisible();
      await expect.poll(() => artworkRequests.length).toBe(1);
      const response = await artworkRequests[0]?.response();
      expect(response?.ok()).toBe(true);
    }
  });
});

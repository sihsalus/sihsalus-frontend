import { readFile } from 'node:fs/promises';
import type { BrowserContext, Page } from '@playwright/test';
import { getSpaBaseUrl, getSpaUrl } from './e2e-urls';

// On BrowserStack (playwright.browserstack.config.ts) each project is named
// after its platform: "…-browserstack" on desktops, "…-browserstack-mobile" on
// real devices, as in "safari-iPhone 15 Pro Max:17-browserstack-mobile". What a
// platform cannot do through Playwright is skipped there and nowhere else.
export const NO_SECOND_CONTEXT = "BrowserStack's real devices do not support a second browser context.";
export const NO_IOS_COMMAND = 'BrowserStack does not support this Playwright command on iOS.';

export const onBrowserStack = (project: string) => project.includes('-browserstack');
export const onRealDevice = (project: string) => project.endsWith('-browserstack-mobile');
export const onIos = (project: string) => onRealDevice(project) && /iphone|ipad/i.test(project);

// Where e2e/browserstack-setup.ts leaves the session it signs in with.
const SAVED_SESSION = 'e2e/storage-state.json';

type Cookies = Parameters<BrowserContext['addCookies']>[0];

/**
 * BrowserStack's real devices open the context without the cookies of the
 * saved session: there `storageState` restores localStorage only, and the SPA
 * goes back to the login. This adds the cookies of the SPA with one of its
 * files open, not one of its pages, so that nothing of the SPA is still loading
 * when the spec goes on. Elsewhere the context already has them and nothing is
 * done.
 */
export async function restoreSession(page: Page, project: string) {
  if (!onRealDevice(project)) return;
  const { cookies } = JSON.parse(await readFile(SAVED_SESSION, 'utf8')) as { cookies: Cookies };
  const host = new URL(getSpaBaseUrl()).hostname;
  await page.goto(getSpaUrl('importmap.json'));
  await page.context().addCookies(cookies.filter((cookie) => cookie.domain?.replace(/^\./, '') === host));
}

/**
 * Whether the server takes this browser as signed in, asked from the page as
 * the SPA asks it. A number is the HTTP status of a request that failed.
 */
export function isSignedIn(page: Page) {
  return page.evaluate(async () => {
    const response = await fetch('/openmrs/ws/rest/v1/session?v=custom:(authenticated)');
    if (!response.ok) return response.status;
    return ((await response.json()) as { authenticated?: boolean }).authenticated === true;
  });
}

// On BrowserStack (playwright.browserstack.config.ts) each project is named
// after its platform: "…-browserstack" on desktops, "…-browserstack-mobile" on
// real devices, as in "safari-iPhone 15 Pro Max:17-browserstack-mobile". What a
// platform cannot do through Playwright is skipped there and nowhere else.
export const NO_SECOND_CONTEXT = "BrowserStack's real devices do not support a second browser context.";
export const NO_IOS_COMMAND = 'BrowserStack does not support this Playwright command on iOS.';

export const onBrowserStack = (project: string) => project.includes('-browserstack');
export const onRealDevice = (project: string) => project.endsWith('-browserstack-mobile');
export const onIos = (project: string) => onRealDevice(project) && /iphone|ipad/i.test(project);

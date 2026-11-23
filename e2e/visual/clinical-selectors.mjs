import assert from "node:assert/strict";
import { mkdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, expect } from "@playwright/test";
import { createRequire } from "node:module";
import { cases, fixtureResponse } from "./clinical-selector-fixtures.mjs";

const semver = createRequire(
  new URL("../../packages/tooling/openmrs/package.json", import.meta.url),
)("semver");
const widths = [375, 768, 1024, 1280, 1440];
const root = fileURLToPath(new URL("../../dist/spa/", import.meta.url));
const artifactDirectory = path.resolve(
  process.argv[2] ?? "artifacts/clinical-selectors",
);
// The online-only fixture uses an isolated HTTP origin so the SPA does not enable offline setup.
const origin = "http://clinical-preview.test";
const spa = "/openmrs/spa/";
const mime = {
  ".css": "text/css",
  ".js": "text/javascript",
  ".html": "text/html",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".png": "image/png",
};
const registry = JSON.parse(
  await readFile(path.join(root, "routes.registry.json"), "utf8"),
);
const requirements = new Map();
for (const definition of Object.values(registry)) {
  for (const [key, range] of Object.entries(
    definition.backendDependencies ?? {},
  )) {
    requirements.set(key, [...(requirements.get(key) ?? []), range]);
  }
}
const modules = Array.from(requirements, ([uuid, ranges]) => {
  const versions = ranges.flatMap((range) => {
    const minimum = semver.minVersion(range);
    return minimum
      ? [minimum.version, `${minimum.major}.${minimum.minor}.${minimum.patch}`]
      : [];
  });
  const version = versions.find((value) =>
    ranges.every((range) => semver.satisfies(value, range)),
  );
  assert.ok(version, "Incompatible fixture requirement for " + uuid);
  return { uuid, version };
});

async function capture(browser, scenario, width) {
  const viewport = { width, height: width === 375 ? 812 : 900 };
  const context = await browser.newContext({
    viewport,
    locale: "es-PE",
    timezoneId: "America/Lima",
    serviceWorkers: "block",
  });
  try {
    const errors = [];
    await context.route("**/*", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === "/_sihsalus/clinical-activity")
        return route.fulfill({ status: 204 });
      if (url.pathname.startsWith(spa) && request.method() === "GET") {
        const relative = url.pathname.slice(spa.length);
        const file = path.resolve(
          root,
          relative.includes("/chart/") ? "index.html" : relative,
        );
        if (!file.startsWith(root)) return route.abort();
        try {
          const body = await readFile(file);
          return route.fulfill({
            body,
            contentType: mime[path.extname(file)] ?? "application/octet-stream",
          });
        } catch (error) {
          if (error.code !== "ENOENT") throw error;
          return route.fulfill({ status: 404 });
        }
      }
      const search =
        request.method() === "POST" &&
        [
          "/openmrs/ws/rest/v1/appointments/search",
          "/openmrs/ws/rest/v1/conceptreferences",
        ].includes(url.pathname);
      if (
        url.pathname.startsWith("/openmrs/ws/") &&
        (request.method() === "GET" || search)
      ) {
        return route.fulfill({ json: fixtureResponse(url, scenario, modules) });
      }
      errors.push(request.method() + " " + url.pathname);
      return route.abort();
    });
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    await page.clock.setFixedTime(new Date("2026-11-20T10:30:00-05:00"));
    await page.goto(
      origin +
        spa +
        "patient/" +
        scenario.patient +
        "/chart/" +
        scenario.dashboard,
    );
    await expect(
      page.getByRole("heading", { name: scenario.title, exact: true }).first(),
    ).toBeVisible({ timeout: 30000 });
    await page
      .getByRole("button", { name: scenario.open, exact: true })
      .click();
    if (scenario.name === "cred")
      await page.getByRole("button", { name: /empezar control/i }).click();

    const search = page.getByRole("searchbox", { name: "Buscar formularios" });
    const rows = page
      .getByRole("table", { name: "Formularios disponibles" })
      .getByRole("button");
    const close = page.getByRole("button", {
      name: "Cerrar formularios",
      exact: true,
    });
    await expect(rows.first()).toBeVisible();
    const count = await rows.count();
    await search.scrollIntoViewIfNeeded();
    await page.evaluate(() => document.fonts.ready);
    await expect(close).toBeInViewport({ ratio: 1 });
    assert.ok(
      await search.evaluate((input) => {
        const form = input.closest("form");
        return (
          form.scrollWidth <= form.clientWidth + 1 &&
          document.documentElement.scrollWidth <= innerWidth + 1
        );
      }),
      "Horizontal overflow: " + scenario.name + " " + width,
    );
    await expect(
      page.getByText("Modo sin conexión no disponible", { exact: true }),
    ).toHaveCount(0);
    if (width >= 1024) {
      const identifier = page.getByText("DEMO", { exact: true }).first();
      await expect(identifier).toBeVisible();
      assert.ok(
        await identifier.evaluate((value) => {
          const frame = value.closest("header").getBoundingClientRect();
          const text = value.getBoundingClientRect();
          return text.left >= frame.left && text.right <= frame.right + 1;
        }),
        "Patient identifier clipped at " + width,
      );
    }
    const target = path.join(
      artifactDirectory,
      scenario.name + "-" + width + ".png",
    );
    const png = await page.screenshot({ path: target, animations: "disabled" });
    assert.equal(png.readUInt32BE(16), width);
    assert.equal(png.readUInt32BE(20), viewport.height);
    assert.equal((await stat(target)).size, png.length);
    await rows.last().scrollIntoViewIfNeeded();
    await expect(rows.last()).toBeInViewport();
    await expect(close).toBeInViewport({ ratio: 1 });
    await search.scrollIntoViewIfNeeded();
    await search.fill("xyzsincoincidencias");
    await expect(
      page
        .getByRole("status")
        .filter({ hasText: "Ningún formulario coincide con la búsqueda." }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Borrar búsqueda" }).click();
    await expect(rows).toHaveCount(count);
    assert.deepEqual(errors, []);
    console.log(scenario.name, width, count + " formularios");
  } finally {
    await context.close();
  }
}

await mkdir(artifactDirectory, { recursive: true });
const browser = await chromium.launch();
try {
  for (const width of widths) {
    for (const scenario of cases) await capture(browser, scenario, width);
  }
} finally {
  await browser.close();
}

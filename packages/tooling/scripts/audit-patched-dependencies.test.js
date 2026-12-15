const assert = require("node:assert/strict");
const test = require("node:test");
const {
  acceptedRisks,
  evaluateAuditReport,
  validatePatchInstallation,
} = require("./audit-patched-dependencies");

const finding = (name, id, url, version) =>
  JSON.stringify({
    value: name,
    children: {
      ID: id,
      URL: url,
      Severity: "high",
      "Tree Versions": [version],
    },
  });

const braces = finding(
  "braces",
  1240992,
  "https://github.com/advisories/GHSA-vfj7-8cjw-p6xm",
  "3.0.3",
);
const cache = finding(
  "http-cache-semantics",
  1240991,
  "https://github.com/advisories/GHSA-ch52-4w7c-c8xp",
  "4.2.0",
);

test("installed local patches protect the known exploit paths", () => {
  validatePatchInstallation();
});

test("audit accepts only the exact advisories covered by tested patches", () => {
  assert.deepEqual(evaluateAuditReport(`${braces}\n`, 1), ["braces"]);
  assert.throws(() => evaluateAuditReport(`${braces}\n${cache}\n`, 1));
  assert.deepEqual(evaluateAuditReport("", 0), []);
});

test("audit fails for new advisories and changed vulnerable versions", () => {
  assert.throws(() =>
    evaluateAuditReport(
      finding("__proto__", 1, "https://example.test", "1.0.0"),
      1,
    ),
  );
  assert.throws(() =>
    evaluateAuditReport(
      `${braces}\n${finding("other", 1, "https://example.test", "1.0.0")}`,
      1,
    ),
  );
  assert.throws(() =>
    evaluateAuditReport(
      finding("braces", 999, "https://example.test", "3.0.3"),
      1,
    ),
  );
  assert.throws(() =>
    evaluateAuditReport(
      finding(
        "braces",
        1240992,
        "https://github.com/advisories/GHSA-vfj7-8cjw-p6xm",
        "3.0.4",
      ),
      1,
    ),
  );
});

test("audit fails closed for malformed output and command errors", () => {
  assert.throws(() => evaluateAuditReport("", 1));
  assert.throws(() => evaluateAuditReport("not-json", 1));
  assert.throws(() => evaluateAuditReport(braces, 0));
  assert.throws(() => evaluateAuditReport(braces, 2));
  assert.throws(() => evaluateAuditReport(braces, 1, "network error"));
});

const tar = (ghsa, version = "7.5.24") =>
  finding("tar", 1, `https://github.com/advisories/${ghsa}`, version);
const before = new Date("2026-12-03T00:00:00Z");

test("audit accepts only the listed advisories of an accepted risk, at its version", () => {
  const listed = acceptedRisks.tar.advisories.map((ghsa) => tar(ghsa)).join("\n");
  assert.deepEqual(evaluateAuditReport(listed, 1, "", before), ["tar"]);
  assert.deepEqual(evaluateAuditReport(`${braces}\n${listed}`, 1, "", before), ["braces", "tar"]);
  assert.throws(() => evaluateAuditReport(tar("GHSA-0000-0000-0000"), 1, "", before), /Unreviewed tar advisory/);
  assert.throws(() => evaluateAuditReport(tar("GHSA-25mm-r35j-6hgm", "7.5.22"), 1, "", before));
  assert.throws(() =>
    evaluateAuditReport(finding("tar", 1, "https://example.test/GHSA-25mm-r35j-6hgm", "7.5.24"), 1, "", before),
  );
});

test("an accepted risk fails again on the day it ends", () => {
  const until = new Date(`${acceptedRisks.tar.until}T00:00:00Z`);
  assert.throws(() => evaluateAuditReport(tar("GHSA-25mm-r35j-6hgm"), 1, "", until), /expired/);
});

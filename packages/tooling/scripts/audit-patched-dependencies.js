const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { existsSync, readFileSync } = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "../../..");
const patched = {
  braces: {
    version: "3.0.3",
    advisory: 1240992,
    url: "https://github.com/advisories/GHSA-vfj7-8cjw-p6xm",
    ranges: ["npm:^3.0.3"],
    patch: "braces-npm-3.0.3-582c14023c.patch",
  },
  "http-cache-semantics": {
    version: "4.3.0",
    ranges: ["npm:^4.1.1", "npm:^4.2.0"],
    patch: "http-cache-semantics-npm-4.3.0-max-stale.patch",
  },
};

// High findings with no local patch yet, accepted on purpose and for a limited
// time: the package, its exact advisories, the one version in the tree, why,
// and the day the acceptance ends. Any other advisory, version or package, and
// any finding after that day, fails as before.
const acceptedRisks = {
  domutils: {
    version: "2.8.0",
    until: "2027-02-01",
    reason:
      "Only html-webpack-plugin uses it, through pretty-error and renderkid, to " +
      "format build errors in Node. The fix is 4.1.0, outside their ranges.",
    advisories: ["GHSA-42h4-gpjh-8xhf", "GHSA-67qx-9g9r-35qr"],
  },
  tar: {
    version: "7.5.24",
    until: "2027-02-01",
    reason:
      "The remaining tar 7 dependency comes from node-gyp for native builds. " +
      "Both frontend assemblers use tar 8 for module archives.",
    advisories: [
      "GHSA-25mm-r35j-6hgm",
      "GHSA-mhqm-9wj8-w7r4",
      "GHSA-jmj2-9c5q-vw73",
      "GHSA-hqgx-p3r3-2cfg",
      "GHSA-gvrf-jx37-rjv5",
      "GHSA-6wwr-g865-f46r",
      "GHSA-4pf9-5fpx-xmr6",
      "GHSA-3wwj-8j6r-q339",
      "GHSA-98v3-7xjr-fg83",
      "GHSA-wpwg-r92p-fjjh",
      "GHSA-rgjp-p5j7-w36x",
      "GHSA-qv2w-fc3h-pm27",
      "GHSA-mpg7-vg3p-wc3m",
      "GHSA-ffhw-4r4q-5cwv",
      "GHSA-7c32-79xj-j3jp",
      "GHSA-72fp-85cc-g945",
      "GHSA-xm6h-2993-3ch9",
      "GHSA-9hmx-4f52-v64x",
      "GHSA-9239-v992-p74f",
      "GHSA-343g-5v7x-x325",
      "GHSA-5qxq-cgm8-6j7r",
    ],
  },
};

function validatePatchInstallation() {
  const manifest = JSON.parse(
    readFileSync(path.join(root, "package.json"), "utf8"),
  );
  const lock = readFileSync(path.join(root, "yarn.lock"), "utf8");
  const found = new Map(Object.keys(patched).map((name) => [name, new Set()]));

  for (const match of lock.matchAll(
    /^ {4}(braces|http-cache-semantics): "([^"]+)"$/gm,
  )) {
    found.get(match[1]).add(match[2]);
  }

  for (const [name, policy] of Object.entries(patched)) {
    const patchPath = path.join(root, ".yarn/patches", policy.patch);
    assert.ok(existsSync(patchPath), `Missing ${patchPath}`);
    assert.deepEqual(
      [...found.get(name)].sort(),
      [...policy.ranges].sort(),
      `Unexpected ${name} dependency range`,
    );

    const patchResolution = `patch:${name}@npm%3A${policy.version}#~/.yarn/patches/${policy.patch}`;
    for (const range of policy.ranges) {
      assert.equal(manifest.resolutions[`${name}@${range}`], patchResolution);
    }
    assert.ok(
      lock.includes(`"${name}@${patchResolution}":`),
      `Missing ${name} patch in lockfile`,
    );
    assert.equal(require(`${name}/package.json`).version, policy.version);
  }

  const braces = require("braces");
  assert.deepEqual(braces.expand("{a,b}"), ["a", "b"]);
  assert.throws(
    () => braces.expand(`${"{".repeat(4000)}x${"}".repeat(4000)}`),
    { name: "SyntaxError", message: /nesting exceeds max depth/ },
  );

  const CachePolicy = require("http-cache-semantics");
  const request = {
    url: "https://example.test/item",
    method: "GET",
    headers: {},
  };
  const staleRequest = {
    ...request,
    headers: { "cache-control": "max-stale=3600" },
  };
  const reusable = (headers) =>
    new CachePolicy(request, {
      status: 200,
      headers,
    }).satisfiesWithoutRevalidation(staleRequest);
  assert.equal(
    reusable({
      "cache-control": "max-age=120",
      "set-cookie": "session=example",
    }),
    false,
  );
  assert.equal(
    reusable({ "cache-control": "max-age=120, proxy-revalidate" }),
    false,
  );
  assert.equal(reusable({ "cache-control": "max-age=120, no-cache" }), false);
  assert.equal(reusable({ "cache-control": "max-age=120, private" }), false);
  assert.equal(reusable({ "cache-control": "max-age=120, no-store" }), false);
  assert.equal(reusable({ "cache-control": "max-age=120" }), true);
}

function evaluateAuditReport(stdout, status, stderr = "", today = new Date()) {
  assert.ok(status === 0 || status === 1, `Audit exited with status ${status}`);
  assert.equal(stderr.trim(), "", `Audit produced stderr: ${stderr.trim()}`);
  const lines = stdout.trim().split(/\r?\n/).filter(Boolean);
  const findings = lines.map((line) => JSON.parse(line));

  if (status === 0) {
    assert.equal(
      findings.length,
      0,
      "Audit returned findings with successful exit status",
    );
    return [];
  }
  assert.ok(findings.length > 0, "Audit failed without a finding");

  for (const finding of findings) {
    if (!(Object.hasOwn(patched, finding.value) && patched[finding.value].advisory !== undefined)) {
      evaluateAcceptedRisk(finding, today);
      continue;
    }
    const policy = patched[finding.value];
    const details = finding.children;
    assert.equal(
      details?.ID,
      policy.advisory,
      `Unreviewed ${finding.value} advisory`,
    );
    assert.equal(details.URL, policy.url);
    assert.equal(details.Severity, "high");
    assert.deepEqual(details["Tree Versions"], [policy.version]);
  }
  return [...new Set(findings.map((finding) => finding.value))];
}

function evaluateAcceptedRisk(finding, today) {
  assert.ok(
    Object.hasOwn(acceptedRisks, finding.value),
    `Unreviewed audit finding: ${finding.value}`,
  );
  const risk = acceptedRisks[finding.value];
  const details = finding.children;
  const prefix = "https://github.com/advisories/";
  const url = String(details?.URL ?? "");
  assert.ok(
    url.startsWith(prefix) && risk.advisories.includes(url.slice(prefix.length)),
    `Unreviewed ${finding.value} advisory: ${url}`,
  );
  assert.equal(details.Severity, "high");
  assert.deepEqual(details["Tree Versions"], [risk.version]);
  assert.ok(
    today < new Date(`${risk.until}T00:00:00Z`),
    `Accepted risk for ${finding.value} expired on ${risk.until}`,
  );
}

function main() {
  validatePatchInstallation();
  const result = spawnSync(
    "yarn",
    ["npm", "audit", "--all", "--recursive", "--severity", "high", "--json"],
    {
      cwd: root,
      encoding: "utf8",
      maxBuffer: 10 * 1024 * 1024,
    },
  );
  if (result.error) throw result.error;
  const accepted = evaluateAuditReport(
    result.stdout,
    result.status,
    result.stderr,
  );
  const risks = accepted.filter((name) => Object.hasOwn(acceptedRisks, name));
  const patches = accepted.filter((name) => !Object.hasOwn(acceptedRisks, name));
  console.log(
    accepted.length
      ? `Audit complete: local patches verified for ${patches.join(", ") || "none"}; ` +
          `accepted risks ${risks.map((name) => `${name} until ${acceptedRisks[name].until}`).join(", ") || "none"}; ` +
          "no other high-severity findings."
      : "Audit complete: no high-severity findings.",
  );
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { acceptedRisks, evaluateAuditReport, validatePatchInstallation };

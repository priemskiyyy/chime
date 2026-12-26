import assert from "node:assert/strict";
import { appendFileSync, readFileSync } from "node:fs";
import path from "node:path";
import { packages as workspacePackages, workspace } from "./packages.mjs";

const changelog = readFileSync(path.join(workspace, "CHANGELOG.md"), "utf8");

const packages = Object.fromEntries(
  workspacePackages.map(({ directory, manifest }) => [
    manifest.name,
    { directory, metadata: manifest },
  ]),
);

const CORE = "@priemskiyyy/chime";

const core = packages[CORE];

assert(core, `${CORE} is not a workspace package.`);

const versions = Object.fromEntries(
  workspacePackages.map(({ manifest }) => [manifest.name, manifest.version]),
);

assert.equal(
  new Set(Object.values(versions)).size,
  1,
  `The packages share one version line, found ${JSON.stringify(versions)}.`,
);

// Every adapter and the React package accept the core minor they were built
// against, so the range follows from core's version instead of being parsed.
const [major, minor] = core.metadata.version.split(".");
const expectedRange = `>=${major}.${minor}.0 <${major}.${Number(minor) + 1}`;

for (const { manifest } of workspacePackages) {
  if (manifest.name === CORE) {
    continue;
  }

  assert.equal(
    manifest.peerDependencies?.[CORE],
    expectedRange,
    `${manifest.name} must peer ${CORE} ${expectedRange}.`,
  );
}

const tag = process.env.RELEASE_TAG;

// A release tag names its package: `<name>-v<version>`. The version always
// starts with a digit, so a name ending in `-v...` is not mistaken for one.
const fromTag =
  tag === undefined
    ? []
    : [
        Object.keys(packages).find(
          (name) => name.split("/").at(-1) === tag.replace(/-v\d[\w.+-]*$/, ""),
        ) ?? tag,
      ];

const selected = [...process.argv.slice(2), ...fromTag];
const names = selected.length === 0 ? Object.keys(packages) : selected;

for (const name of names) {
  const configuration = packages[name];

  assert(configuration, `Unknown release package: ${name}`);

  const { metadata, directory } = configuration;

  // The publish workflow's `--access public` and npm provenance check the
  // access level and the repository URL, so only the rest is read here.
  assert.equal(metadata.license, "MIT");
  assert.equal(metadata.repository.directory, directory);
  assert.equal(
    metadata.bugs.url,
    "https://github.com/priemskiyyy/chime/issues",
  );
  assert.match(metadata.version, /^\d+\.\d+\.\d+(?:-[\w.-]+)?$/);

  const entry = changelog
    .split("\n")
    .find((line) => line.startsWith(`## ${name} ${metadata.version} - `));

  assert(entry, `${name} ${metadata.version} needs a changelog entry.`);

  if (tag !== undefined) {
    // An `Unreleased` heading, or anything else that is not a date, blocks the
    // publish rather than shipping a version nobody dated.
    assert.match(
      entry,
      / - \d{4}-\d{2}-\d{2}$/,
      "Date the changelog entry before publishing a release.",
    );
    assert.equal(
      tag,
      `${name.split("/").at(-1)}-v${metadata.version}`,
      "Release tag must match the package version.",
    );
  }

  const prerelease = process.env.RELEASE_PRERELEASE;

  if (prerelease !== undefined) {
    assert.equal(
      prerelease,
      String(metadata.version.includes("-")),
      "The GitHub prerelease flag must match the package version suffix.",
    );
  }

  if (process.env.GITHUB_OUTPUT !== undefined && tag !== undefined) {
    appendFileSync(process.env.GITHUB_OUTPUT, `package=${name}\n`);
  }

  console.log(`Release metadata is valid for ${name} ${metadata.version}.`);
}

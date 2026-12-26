import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { entriesOf, packages, workspace as root } from "./packages.mjs";

const relative = (file) => path.relative(root, file);
const docs = path.join(root, "docs");
const output = path.join(docs, ".vitepress/dist");

// The pages the site config links, read from the config itself so the list is
// written once. A page the config does not link is unreachable from the
// sidebar, and a link with no page is a dead link the moment it ships.
const CANONICAL_PAGES = Array.from(
  readFileSync(path.join(docs, ".vitepress/config.ts"), "utf8").matchAll(
    /\blink: "(\/[^"]*)"/g,
  ),
  ([, link]) => (link === "/" ? "index.md" : `${link.slice(1)}.md`),
);

// A test count, a coverage figure or a line count in prose is true on the day
// it is written and false after the next change. The gate that measures it
// reports it, so the prose points there instead.
const COUNTS =
  /\b\d[\d,]*\s+(?:tests?|test files|test cases|specs?|lines|scripts)\b|\b\d+(?:\.\d+)?\s*%\s*(?:of\s+)?(?:statements?|branch(?:es)?|functions?|lines?|coverage)\b|\bcoverage\b[^.\n]{0,60}\b\d+(?:\.\d+)?\s*%/i;

// npm renders a package README away from the repository, so its links are
// absolute: a repository file by its GitHub address, or an anchor on its own
// page. A relative link would 404 on npmjs.com.
const REPOSITORY =
  /^https:\/\/github\.com\/priemskiyyy\/chime\/(?:blob|tree)\/main\//;

// A contributor's own file paths must not reach public text.
const PRIVATE =
  /\/Users\/[^/\s]+\/|\/home\/[^/\s]+\/|~\/(?:Desktop|Documents|Downloads|Library)\b|[A-Za-z]:\\Users\\/;

const readmes = (group) => {
  const directory = path.join(root, group);

  if (!existsSync(directory)) {
    return [];
  }

  return readdirSync(directory)
    .map((name) => path.join(directory, name, "README.md"))
    .filter((file) => existsSync(file));
};

const docsPages = readdirSync(docs, { recursive: true })
  .filter((entry) => entry.endsWith(".md") && !entry.startsWith(".vitepress"))
  .map((entry) => path.join(docs, entry));

const packageReadmes = packages.map(({ directory }) =>
  path.join(root, directory, "README.md"),
);

const sources = [
  ...docsPages,
  ...packageReadmes,
  ...readmes("examples"),
  ...[
    "README.md",
    "CONTRIBUTING.md",
    "RELEASING.md",
    "SECURITY.md",
    "SUPPORT.md",
    "CHANGELOG.md",
  ].map((file) => path.join(root, file)),
].filter((file) => existsSync(file));

// Every published specifier, so a mistyped package name in prose or in a
// snippet is caught.
const specifiers = new Set(
  packages.flatMap(({ manifest }) =>
    entriesOf(manifest).map(([specifier]) => specifier),
  ),
);

const pages = docsPages.map((file) => path.relative(docs, file));
const uncanonical = pages.filter((page) => !CANONICAL_PAGES.includes(page));

assert.deepEqual(
  uncanonical,
  [],
  `These pages are missing from the sidebar's canonical list: ${uncanonical.join(", ")}`,
);

const unwritten = CANONICAL_PAGES.filter((page) => !pages.includes(page));

assert.deepEqual(
  unwritten,
  [],
  `These sidebar entries have no page: ${unwritten.join(", ")}`,
);

// The text under one `##` heading of a page.
const sectionOf = (markdown, heading) => {
  const start = markdown.indexOf(`\n## ${heading}\n`);

  assert.notEqual(start, -1, `Missing the "${heading}" section`);

  const end = markdown.indexOf("\n## ", start + 1);

  return markdown.slice(start, end === -1 ? undefined : end);
};

// Every test the architecture page names must exist, so a renamed or deleted
// test cannot leave an invariant citing a guard that is gone. A test name in a
// template literal is cited as its template text.
const tests = packages
  .flatMap(({ directory }) => {
    const source = path.join(root, directory, "src");

    return readdirSync(source, { recursive: true })
      .filter((entry) => /\.test\.tsx?$/.test(entry))
      .map((entry) => readFileSync(path.join(source, entry), "utf8"));
  })
  .join("\n");

const guards = sectionOf(
  readFileSync(path.join(docs, "internals/architecture.md"), "utf8"),
  "Invariants and the tests that guard them",
);

const cited = guards
  .split("\n")
  .filter((line) => line.startsWith("|"))
  .flatMap((line) =>
    Array.from(
      line
        .split("|")
        .at(-2)
        .matchAll(/`([^`]+)`/g),
      ([, name]) => name,
    ),
  );

assert.ok(cited.length > 0, "The invariant table names no tests");

const vanished = cited.filter((name) => !tests.includes(name));

assert.deepEqual(
  vanished,
  [],
  `The architecture page cites tests that no test file names:\n  ${vanished.join("\n  ")}\n`,
);

// The peer ranges are stated once, in the adapters page, and must be the ones
// the manifests declare. The core is "the core" in the table, so its range is
// looked for on the page, and a named peer is followed by its range in the
// row of its package.
const adapters = readFileSync(path.join(docs, "adapters.md"), "utf8");
const adapterRows = adapters.split("\n");

const stale = packages.flatMap(({ manifest }) => {
  const row = adapterRows.find((line) =>
    line.startsWith(`| \`${manifest.name}\``),
  );

  if (row === undefined) {
    return [`${manifest.name} has no row in docs/adapters.md`];
  }

  return Object.entries(manifest.peerDependencies ?? {}).flatMap(
    ([peer, range]) => {
      const stated =
        peer === "@priemskiyyy/chime"
          ? adapters.includes(`\`${range}\``)
          : row.includes(`\`${peer}\` \`${range}\``);

      if (stated) {
        return [];
      }

      return [`${manifest.name} peers ${peer} ${range}`];
    },
  );
});

assert.deepEqual(
  stale,
  [],
  `docs/adapters.md does not state these peer ranges:\n  ${stale.join("\n  ")}\n`,
);

// Every error code, diagnostic code and event name is documented in the API
// page, in the section that lists them, so adding one without saying what it
// means fails here.
const api = readFileSync(path.join(docs, "api.md"), "utf8");

const coreTypes = path.join(
  root,
  packages.find(({ manifest }) => manifest.name === "@priemskiyyy/chime")
    .directory,
  "src/types",
);

const unionMembers = (file) =>
  Array.from(
    readFileSync(path.join(coreTypes, file), "utf8").matchAll(
      /^\s*\|\s*"([^"]+)"/gm,
    ),
    ([, member]) => member,
  );

const eventNames = Array.from(
  readFileSync(path.join(coreTypes, "ChimeEvents.ts"), "utf8").matchAll(
    /^ {2}(\w+):/gm,
  ),
  ([, event]) => event,
);

const undocumented = [
  ["ChimeErrorCode", "Results and errors", unionMembers("ChimeErrorCode.ts")],
  ["DiagnosticCode", "Diagnostics", unionMembers("DiagnosticCode.ts")],
  ["ChimeEvents", "Events", eventNames],
].flatMap(([type, heading, members]) => {
  assert.ok(members.length > 0, `Found no members of ${type}`);

  const section = sectionOf(api, heading);

  return members
    .filter((member) => !section.includes(`\`${member}\``))
    .map((member) => `${type} ${member} is not in the "${heading}" section`);
});

assert.deepEqual(
  undocumented,
  [],
  `docs/api.md leaves these out:\n  ${undocumented.join("\n  ")}\n`,
);

// The anchor slugs GitHub and npm give the headings of a page.
const slugsOf = (prose) =>
  new Set(
    Array.from(prose.matchAll(/^#{1,6}\s+(.+?)\s*$/gm), ([, heading]) =>
      heading
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s-]/gu, "")
        .replace(/\s/g, "-"),
    ),
  );

// Every miss is collected rather than thrown at the first one: a single dead
// link per run turns fixing a set of them into a set of round trips.
const broken = [];
const unfit = [];
const anchors = [];
let checked = 0;

for (const file of sources) {
  const markdown = readFileSync(file, "utf8");
  const name = relative(file);

  // Code fences are left alone because a link inside one is sample text.
  const prose = markdown.replace(/```[\s\S]*?```/g, "");

  if (docsPages.includes(file)) {
    const frontmatter = markdown.match(/^---\n([\s\S]*?)\n---\n/)?.[1] ?? "";

    assert.match(
      frontmatter,
      /^description: "[^"\n]+"$/m,
      `${name}: missing frontmatter description`,
    );
    assert.equal(
      prose.match(/^# .+$/gm)?.length,
      1,
      `${name}: expected exactly one h1`,
    );
  }

  assert.doesNotMatch(
    markdown,
    /^\s*(?:<!--\s*)?(?:generated (?:by|with)|co-authored-by:)/im,
    `${name}: remove an authoring attribution from public documentation`,
  );
  assert.doesNotMatch(
    markdown,
    PRIVATE,
    `${name}: a local file path does not belong in public text`,
  );
  // A regex literal here would round-trip through Prettier as the character
  // itself, so the ban is written as a code point comparison instead.
  assert.equal(
    markdown.includes(String.fromCharCode(0x2014)),
    false,
    `${name}: the project writes without em dashes`,
  );

  assert.doesNotMatch(
    prose,
    COUNTS,
    `${name}: a test count, a coverage figure or a line count goes stale in prose, so name the gate that reports it`,
  );

  // Metro does not run a top-level await in an app bundle, so a boot snippet
  // must not show one. A snippet that imports the mock is a test or a script.
  for (const [, body] of markdown.matchAll(/```tsx?\n([\s\S]*?)```/g)) {
    if (body.includes("@priemskiyyy/chime/mock")) {
      continue;
    }

    assert.doesNotMatch(
      body,
      /^await chime\.(?:start|registerBackgroundHandler)\(/m,
      `${name}: a boot snippet awaits at module scope, and Metro does not run a top-level await`,
    );
  }

  for (const [specifier] of markdown.matchAll(
    /@priemskiyyy\/chime(?:-[a-z0-9]+)*(?:\/[a-z]+)?/g,
  )) {
    assert.ok(
      specifiers.has(specifier),
      `${name}: ${specifier} is not a package or an entry point of this repository`,
    );
  }

  for (const [, repoPath] of prose.matchAll(
    /`((?:packages|docs|scripts|examples|\.github)\/[^`\s*<>{}]+)`/g,
  )) {
    checked += 1;

    if (!existsSync(path.join(root, repoPath.replace(/\/$/, "")))) {
      broken.push(`${name} -> \`${repoPath}\``);
    }
  }

  for (const [, target] of prose.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    let location = target;
    let from = path.dirname(file);

    if (packageReadmes.includes(file) && !/^(?:https?:\/\/|#)/i.test(target)) {
      unfit.push(`${name} -> ${target}`);
      continue;
    }

    if (REPOSITORY.test(location)) {
      location = location.replace(REPOSITORY, "");
      from = root;
    } else if (/^[a-z][a-z0-9+.-]*:/i.test(location)) {
      continue;
    }

    checked += 1;

    const [pathname, hash] = location.split("#");
    const resolved = pathname === "" ? file : path.resolve(from, pathname);

    if (!existsSync(resolved)) {
      broken.push(`${name} -> ${target}`);
      continue;
    }

    if (hash && packageReadmes.includes(file) && pathname === "") {
      if (!slugsOf(prose).has(decodeURIComponent(hash))) {
        broken.push(`${name} -> ${target}`);
      }

      continue;
    }

    if (hash) {
      anchors.push({
        source: name,
        target: resolved,
        hash: decodeURIComponent(hash),
      });
    }
  }
}

assert.deepEqual(
  unfit,
  [],
  `A package README link must be an https URL or an anchor on the same page, because npm renders the README away from the repository:\n  ${unfit.join("\n  ")}\n`,
);

assert.deepEqual(
  broken,
  [],
  `Dead relative links and file references:\n  ${broken.join("\n  ")}\n`,
);

// The site build fails on a dead link but not on a missing heading, so every
// anchor that points into a documentation page is looked up in the built HTML.
const pageOf = (markdownFile) =>
  path.join(
    output,
    path.relative(docs, markdownFile).replace(/\.md$/, ".html"),
  );

const unbuilt = docsPages.filter((file) => !existsSync(pageOf(file)));

assert.deepEqual(
  unbuilt.map(relative),
  [],
  "Build the documentation before verifying it",
);

const identifiers = new Map();

const identifiersOf = (page) => {
  if (!identifiers.has(page)) {
    identifiers.set(
      page,
      new Set(
        Array.from(
          readFileSync(page, "utf8").matchAll(/\sid="([^"]+)"/g),
          ([, id]) => id,
        ),
      ),
    );
  }

  return identifiers.get(page);
};

const lost = anchors
  .filter(({ target }) => docsPages.includes(target))
  .filter(({ target, hash }) => !identifiersOf(pageOf(target)).has(hash))
  .map(
    ({ source, target, hash }) => `${source} -> ${relative(target)}#${hash}`,
  );

assert.deepEqual(
  lost,
  [],
  `Anchors with no heading:\n  ${lost.join("\n  ")}\n`,
);

console.log(
  `Verified ${checked} links and file references across ${sources.length} markdown sources, and ${anchors.length} anchors against ${pages.length} built pages.`,
);

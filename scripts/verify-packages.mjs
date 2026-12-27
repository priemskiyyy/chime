import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import ts from "typescript";
import { packages as workspacePackages, workspace } from "./packages.mjs";

// The compilers an application may use: the oldest one that was tried, the one of this workspace and the native one. The folder is where the consumer has it.
const COMPILERS = [
  { folder: "typescript-5", version: "5.8.3" },
  { folder: "typescript-6", version: "6.0.3" },
  { folder: "typescript-7", version: "7.1.2" },
];

const consumer = mkdtempSync(path.join(tmpdir(), "chime-consumer-"));
const artifacts = path.join(workspace, ".artifacts");
const release = path.join(artifacts, "release");

const root = JSON.parse(
  readFileSync(path.join(workspace, "package.json"), "utf8"),
);

const packages = workspacePackages.map(({ directory, manifest }) => ({
  directory: path.join(workspace, directory),
  manifest,
}));

const run = (command, args, cwd = consumer) => {
  const result = spawnSync(command, args, {
    cwd,
    encoding: "utf8",
    timeout: 300_000,
  });

  if (result.status !== 0) {
    throw new Error(
      `${command} ${args.join(" ")} failed:\n${result.stdout}\n${result.stderr}`,
      { cause: result.error },
    );
  }

  return result.stdout;
};

const write = (file, source) =>
  writeFileSync(path.join(consumer, file), source);

const json = (file, value) =>
  write(file, JSON.stringify(value, null, 2) + "\n");

// Most applications leave exactOptionalPropertyTypes off, and it changes what a type accepts.
const compile = (project) => {
  for (const { folder } of COMPILERS) {
    for (const exact of ["true", "false"]) {
      run("node", [
        path.join(consumer, "node_modules", folder, "bin/tsc"),
        "--noEmit",
        "-p",
        project,
        "--exactOptionalPropertyTypes",
        exact,
      ]);
    }
  }
};

// Copies a packed tarball with its checksum into the directory the publish
// workflow uploads as the release artifact.
const stageRelease = (name, tarball) => {
  const directory = path.join(release, name);
  const filename = path.basename(tarball);

  const checksum = createHash("sha256")
    .update(readFileSync(tarball))
    .digest("hex");

  mkdirSync(directory, { recursive: true });
  copyFileSync(tarball, path.join(directory, filename));
  writeFileSync(
    path.join(directory, "SHA256SUMS"),
    `${checksum}  ${filename}\n`,
  );
};

try {
  rmSync(release, { recursive: true, force: true });
  mkdirSync(artifacts, { recursive: true });

  const tarballs = packages.map(({ directory, manifest }) => {
    run("pnpm", ["exec", "publint", directory], workspace);

    const [packed] = JSON.parse(
      run(
        "npm",
        ["pack", "--ignore-scripts", "--json", "--pack-destination", artifacts],
        directory,
      ),
    );

    assert(packed.files.some((file) => file.path === "README.md"));
    assert(packed.files.some((file) => file.path === "LICENSE"));
    assert(
      !packed.files.some((file) =>
        /(?:^src\/|\.(test|fixture|contracts)\.)/.test(file.path),
      ),
    );

    for (const field of ["dependencies", "peerDependencies"]) {
      assert(
        !Object.values(manifest[field] ?? {}).some((range) =>
          range.startsWith("workspace:"),
        ),
      );
    }

    for (const file of readdirSync(path.join(directory, "dist"))) {
      if (file.endsWith(".d.ts")) {
        const declaration = ts.createSourceFile(
          file,
          readFileSync(path.join(directory, "dist", file), "utf8"),
          ts.ScriptTarget.Latest,
          true,
        );

        const inspect = (node) => {
          assert(
            ![ts.SyntaxKind.AnyKeyword, ts.SyntaxKind.ReadonlyKeyword].includes(
              node.kind,
            ),
            `${manifest.name}/${file} exposes forbidden type syntax ${ts.SyntaxKind[node.kind]}.`,
          );
          ts.forEachChild(node, inspect);
        };

        inspect(declaration);
      }

      if (!file.endsWith(".js")) {
        continue;
      }

      // JSDoc examples ship in the output and import SDKs on purpose.
      const source = readFileSync(
        path.join(directory, "dist", file),
        "utf8",
      ).replace(/\/\*[\s\S]*?\*\//g, "");

      assert(
        !/from\s+["']src\//.test(source),
        `${manifest.name} retained a source alias.`,
      );
      assert(
        !/(?:from\s*|import\s*\()\s*["'](?:expo-|react-native|@notifee\/|@react-native-firebase\/)/.test(
          source,
        ),
        `${manifest.name} loaded a native SDK.`,
      );
    }

    const tarball = path.join(artifacts, packed.filename);

    stageRelease(packed.name, tarball);

    return tarball;
  });

  json("package.json", {
    name: "chime-packed-consumer",
    private: true,
    type: "module",
    dependencies: Object.fromEntries([
      ...[
        "zod",
        "react",
        "react-dom",
        "@types/react",
        "@types/react-dom",
        "@types/node",
      ].map((name) => [name, root.devDependencies[name]]),
      ...COMPILERS.map(({ folder, version }) => [
        folder,
        `npm:typescript@${version}`,
      ]),
    ]),
  });
  console.log(
    `Installing ${packages.length} tarballs into an isolated consumer without native SDKs...`,
  );
  run("npm", [
    "install",
    "--ignore-scripts",
    "--no-audit",
    "--no-fund",
    "--legacy-peer-deps",
    ...tarballs,
  ]);

  for (const name of [
    "react-native",
    "expo-notifications",
    "react-native-onesignal",
    "@notifee/react-native",
  ]) {
    assert(
      !existsSync(path.join(consumer, "node_modules", name)),
      `${name} must be absent for the import-safety check.`,
    );
  }

  write(
    "smoke.mjs",
    `import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { z } from "zod";
import { Chime } from "@priemskiyyy/chime";
import { createMockAdapter } from "@priemskiyyy/chime/mock";
import { encodeEnvelope, decodeEnvelope } from "@priemskiyyy/chime/protocol";
import { ChimeProvider, useChimeStatus } from "@priemskiyyy/chime-react";
import { expo } from "@priemskiyyy/chime-expo";
import { firebase } from "@priemskiyyy/chime-firebase";
import { notifee } from "@priemskiyyy/chime-notifee";
import { oneSignal } from "@priemskiyyy/chime-onesignal";
assert([expo, firebase, notifee, oneSignal].every((factory) => typeof factory === "function"));
const schema = { message: z.string().transform((value) => value.length) };
const mock = createMockAdapter();
const client = new Chime({ adapter: mock.adapter, schema });
const View = () => createElement("span", null, useChimeStatus().state);
assert.equal(renderToString(createElement(ChimeProvider, { chime: client }, createElement(View))), "<span>idle</span>");
assert.equal(mock.calls.acquire, 0);
const encoded = encodeEnvelope(schema, { type: "message", event: { id: "one" }, data: "hello" });
assert.equal(encoded.status, "encoded");
assert.equal(decodeEnvelope(schema, encoded.value).notification.data, 5);
assert.equal((await client.start()).status, "active");
assert.equal((await client.display({ id: "one", type: "message", data: "hello", content: { title: "Hello" } })).status, "submitted");
client.dispose();
assert.equal(mock.calls.dispose, 1);
console.log("Packed imports, server rendering and runtime smoke passed.");
`,
  );
  process.stdout.write(run("node", ["smoke.mjs"]));

  json("tsconfig.json", {
    compilerOptions: {
      target: "ES2022",
      lib: ["ES2022", "DOM"],
      module: "NodeNext",
      moduleResolution: "NodeNext",
      strict: true,
      exactOptionalPropertyTypes: true,
      noUncheckedIndexedAccess: true,
      skipLibCheck: false,
      noEmit: true,
    },
    include: ["contracts.ts"],
  });
  write(
    "contracts.ts",
    `import { z } from "zod";
import { Chime, notification } from "@priemskiyyy/chime";
import { createMockAdapter } from "@priemskiyyy/chime/mock";
import { encodeEnvelope } from "@priemskiyyy/chime/protocol";
const schema = {
  message: notification({
    schema: z.string().transform((value) => value.length),
    actions: {
      reply: {
        title: "Reply",
        execution: "foreground",
        input: z.string().transform((value) => value.length),
        text: { placeholder: "Reply", submit: "Send" },
      },
    },
  }),
};
const mock = createMockAdapter();
const client = new Chime({ adapter: mock.adapter, schema });
encodeEnvelope(schema, { type: "message", event: { id: "one" }, data: "hello" });
// @ts-expect-error Wire input is the validator input.
encodeEnvelope(schema, { type: "message", event: { id: "one" }, data: 1 });
client.interactions.consume((interaction) => {
  const data: number = interaction.data;
  if (interaction.action === "reply") {
    const input: number = interaction.input;
    console.log(input > data);
  }
}, { ready: true });
const native = client.native;
if (native.status === "available") {
  const calls: number = native.adapter.calls.acquire;
  console.log(calls);
}
`,
  );
  compile("tsconfig.json");

  console.log("Checking adapter declarations with the pinned native SDKs...");

  const sdks = [
    "expo",
    "expo-notifications",
    "expo-task-manager",
    "@react-native-firebase/app",
    "@react-native-firebase/messaging",
    "@notifee/react-native",
    "react-native-onesignal",
    "react-native",
  ];

  const versions = { ...root.devDependencies, expo: "57.0.25" };

  run("npm", [
    "install",
    "--ignore-scripts",
    "--no-audit",
    "--no-fund",
    "--legacy-peer-deps",
    ...sdks.map((name) => `${name}@${versions[name]}`),
  ]);
  write(
    "adapters.ts",
    `import type * as Expo from "expo-notifications";
import type * as TaskManager from "expo-task-manager";
import type * as Firebase from "@react-native-firebase/messaging";
import type Notifee from "@notifee/react-native";
import type { OneSignal } from "react-native-onesignal";
import { Platform } from "react-native";
import { combine } from "@priemskiyyy/chime";
import { expo } from "@priemskiyyy/chime-expo";
import { firebase } from "@priemskiyyy/chime-firebase";
import { notifee } from "@priemskiyyy/chime-notifee";
import { oneSignal } from "@priemskiyyy/chime-onesignal";
declare const expoSdk: typeof Expo;
declare const manager: typeof TaskManager;
declare const firebaseSdk: typeof Firebase;
declare const notifeeSdk: typeof Notifee;
declare const oneSignalSdk: typeof OneSignal;
expo({ sdk: expoSdk, platform: Platform.OS, push: { service: "native" }, background: { manager, task: { id: "notifications" } } });
firebase({ sdk: firebaseSdk, messaging: firebaseSdk.getMessaging(), platform: Platform.OS });
notifee({ sdk: notifeeSdk, platform: Platform.OS });
oneSignal({ sdk: oneSignalSdk, platform: Platform.OS });
combine({
  transport: firebase({ sdk: firebaseSdk, messaging: firebaseSdk.getMessaging(), platform: "ios" }),
  presenter: notifee({ sdk: notifeeSdk, platform: "ios" }),
});
`,
  );
  json("tsconfig.native.json", {
    extends: "./tsconfig.json",
    compilerOptions: {
      module: "ESNext",
      moduleResolution: "Bundler",
      skipLibCheck: true,
    },
    include: ["adapters.ts"],
  });
  compile("tsconfig.native.json");
  console.log(
    `Verified ${packages.length} packed packages. Release artifacts are in .artifacts/release.`,
  );
} finally {
  rmSync(consumer, { recursive: true, force: true });
}

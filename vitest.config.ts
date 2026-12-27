import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import type { Plugin, TestProjectConfiguration } from "vitest/config";

const packages = [
  "core",
  "react",
  "adapters/expo",
  "adapters/firebase",
  "adapters/notifee",
  "adapters/onesignal",
];

// A specifier like `src/utils/Chime` belongs to the package whose `/src/` folder holds the importer.
const sources: Plugin = {
  name: "chime-package-sources",
  enforce: "pre",
  resolveId(specifier, importer) {
    if (!specifier.startsWith("src/") || importer === undefined) {
      return null;
    }

    const boundary = importer.indexOf("/src/");

    if (boundary < 0) {
      return null;
    }

    const base = importer.slice(0, boundary) + "/" + specifier;

    for (const extension of [".ts", ".tsx"]) {
      if (existsSync(base + extension)) {
        return base + extension;
      }
    }

    return null;
  },
};

const toPath = (path: string) => fileURLToPath(new URL(path, import.meta.url));

const workspaceAliases = {
  "@priemskiyyy/chime/protocol": toPath("./packages/core/src/protocol.ts"),
  "@priemskiyyy/chime/mock": toPath("./packages/core/src/mock.ts"),
  "@priemskiyyy/chime/testing": toPath("./packages/core/src/testing.ts"),
  "@priemskiyyy/chime": toPath("./packages/core/src/index.ts"),
};

// The example apps run on react-native-web under jsdom, as the web export does, but unstyled: Uniwind's web runtime needs the browser's CSS object model, so a stub stands in for it. Third-party React Native sources are inlined so the alias reaches their own react-native imports, and they are given the app's React so one copy renders.
const examples = {
  extends: true,
  plugins: [sources],
  define: { __DEV__: "false" },
  resolve: {
    alias: {
      ...workspaceAliases,
      "@priemskiyyy/chime-react": toPath("./packages/react/src/index.ts"),
      "react-native": toPath("./examples/expo/node_modules/react-native-web"),
      uniwind: toPath("./examples/expo/src/testing/uniwind.ts"),
      react: toPath("./examples/expo/node_modules/react"),
      "react-dom": toPath("./examples/expo/node_modules/react-dom"),
    },
    mainFields: ["module", "main"],
    extensions: [
      ".web.tsx",
      ".web.ts",
      ".web.js",
      ".tsx",
      ".ts",
      ".js",
      ".mjs",
      ".json",
    ],
  },
  test: {
    name: "examples",
    include: ["examples/**/*.test.{ts,tsx}"],
    environment: "jsdom",
    server: {
      deps: {
        inline: [
          "react-native-safe-area-context",
          "react-native-svg",
          "phosphor-react-native",
        ],
      },
    },
  },
} satisfies TestProjectConfiguration;

export default defineConfig({
  test: {
    globals: false,
    restoreMocks: true,
    coverage: {
      provider: "v8",
      include: ["packages/**/src/**/*.{ts,tsx}"],
      exclude: [
        "**/*.test.*",
        "**/*.contracts.*",
        "**/*.fixture.*",
        "**/types/**",
        "**/index.ts",
        "**/protocol.ts",
        "**/mock.ts",
        "**/testing.ts",
      ],
      reporter: ["text", "json-summary", "html"],
      thresholds: { statements: 90, branches: 85, functions: 90, lines: 90 },
    },
    projects: [
      ...packages.map((name): TestProjectConfiguration => ({
        extends: true,
        plugins: [sources],
        test: {
          name: name.replace("adapters/", ""),
          include: [`packages/${name}/src/**/*.test.{ts,tsx}`],
          environment: name === "react" ? "jsdom" : "node",
          setupFiles: [toPath("./tests/leftTimers.setup.ts")],
        },
        resolve: { alias: workspaceAliases },
      })),
      examples,
    ],
  },
});

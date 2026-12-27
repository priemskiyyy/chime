import eslint from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

const restrictions = [
  [
    "TSAsExpression",
    "Narrow, annotate, or use satisfies instead of asserting.",
  ],
  [
    "TSTypeAssertion",
    "Narrow, annotate, or use satisfies instead of asserting.",
  ],
  ["TSNonNullExpression", "Return early when the value is absent."],
  ["TSEnumDeclaration", "Use a discriminated union or typed lookup."],
  ["SwitchStatement", "Use early returns and an exhaustive never check."],
  ["UnaryExpression[operator='void']", "Handle the promise explicitly."],
  [
    "AssignmentExpression[operator=/^(\\?\\?=|\\|\\|=|&&=)$/]",
    "Use explicit assignment.",
  ],
  [
    "TSPropertySignature[readonly=true]",
    "Publish frozen values without readonly syntax.",
  ],
  [
    "TSIndexSignature[readonly=true]",
    "Publish frozen values without readonly syntax.",
  ],
  [
    "PropertyDefinition[readonly=true]",
    "Use a private owner for mutable state.",
  ],
  [
    "TSParameterProperty[readonly=true]",
    "Use a private owner for mutable state.",
  ],
  ["TSMappedType[readonly]", "Do not use readonly mapped modifiers."],
  ["TSTypeOperator[operator='readonly']", "Use ordinary array types."],
  [
    "TSTypeReference[typeName.name=/^(Readonly|ReadonlyArray|ReadonlyMap|ReadonlySet|DeepReadonly)$/]",
    "Use ordinary types and freeze published snapshots.",
  ],
  ["ExportAllDeclaration", "List public exports explicitly."],
  [
    "TSPropertySignature[key.name=/^[a-z].*(Id|At|Ms)$/]",
    "Group identifiers, timestamps and durations in their domain object.",
  ],
  [
    "ExpressionStatement > LogicalExpression",
    "Use an explicit if with braces.",
  ],
  ["ReturnStatement > ConditionalExpression", "Return early from an if."],
  [
    "ArrowFunctionExpression > ConditionalExpression.body",
    "Use a block with early returns.",
  ],
  [
    "ImportDeclaration[source.value=/^[.]/]",
    "Use src/ or public package imports.",
  ],
  [
    "ImportExpression[source.value=/^[.]/]",
    "Use src/ or public package imports for dynamic imports.",
  ],
  [
    "TSImportType[source.value=/^[.]/]",
    "Use src/ or public package imports for imported types.",
  ],
  [
    "CallExpression[callee.property.name='map'][callee.object.callee.property.name='filter'], CallExpression[callee.property.name='filter'][callee.object.callee.property.name='map']",
    "Use one flatMap with early returns.",
  ],
  [
    "ExportNamedDeclaration[source.value=/^[.]/]",
    "Use src/ imports at entry points.",
  ],
  [
    "MemberExpression[property.name='throwIfAborted']",
    "Check signal.aborted for native portability.",
  ],
  [
    "MemberExpression[object.name='AbortSignal'][property.name=/^(abort|any|timeout)$/]",
    "Use an AbortController for native portability.",
  ],
].map(([selector, message]) => ({ selector, message }));

const reexport = {
  selector: "ExportNamedDeclaration[source]",
  message: "Re-export only at public entry points.",
};

const entries = [
  "**/src/index.ts",
  "packages/core/src/protocol.ts",
  "packages/core/src/mock.ts",
  "packages/core/src/testing.ts",
];

export default tseslint.config(
  {
    ignores: [
      "**/dist/**",
      "coverage/**",
      ".artifacts/**",
      "tasks/**",
      "**/.expo/**",
      "examples/*/ios/**",
      "examples/*/android/**",
      "docs/.vitepress/cache/**",
      "docs/.vitepress/.temp/**",
      // An application of its own, which its own compiler and tests check.
      "evals/{app,hidden,solution}/**",
    ],
  },
  { linterOptions: { noInlineConfig: true } },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["scripts/**/*.mjs", "evals/*.mjs"],
    languageOptions: {
      globals: {
        console: "readonly",
        process: "readonly",
        URL: "readonly",
        Buffer: "readonly",
      },
    },
  },
  {
    files: ["**/*.{js,mjs,ts,tsx}"],
    rules: {
      curly: ["error", "all"],
      "no-else-return": ["error", { allowElseIf: false }],
      "padding-line-between-statements": [
        "error",
        { blankLine: "always", prev: "*", next: ["const", "let"] },
        { blankLine: "always", prev: ["const", "let"], next: "*" },
        {
          blankLine: "any",
          prev: ["singleline-const", "singleline-let"],
          next: ["singleline-const", "singleline-let"],
        },
        { blankLine: "always", prev: "*", next: "block-like" },
        { blankLine: "always", prev: "block-like", next: "*" },
        { blankLine: "always", prev: "*", next: "return" },
      ],
    },
  },
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/consistent-type-definitions": ["error", "type"],
      // tsc enforces it with noUnusedLocals and noUnusedParameters, which exempt underscore names.
      "@typescript-eslint/no-unused-vars": "off",
      "@typescript-eslint/no-floating-promises": [
        "error",
        { ignoreVoid: false },
      ],
      "@typescript-eslint/no-misused-promises": "error",
      "@typescript-eslint/no-unsafe-assignment": "error",
      "@typescript-eslint/no-unsafe-argument": "error",
      "@typescript-eslint/no-unsafe-call": "error",
      "@typescript-eslint/no-unsafe-member-access": "error",
      "@typescript-eslint/no-unsafe-return": "error",
      "no-restricted-syntax": ["error", ...restrictions],
    },
  },
  {
    files: ["packages/**/src/**/*.{ts,tsx}"],
    ignores: entries,
    rules: { "no-restricted-syntax": ["error", ...restrictions, reexport] },
  },
  {
    files: ["packages/core/src/**/*.ts"],
    ignores: [
      ...entries,
      "**/*.test.ts",
      "**/*.contracts.ts",
      "**/*.fixture.ts",
      "**/testing/**",
    ],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...restrictions,
        reexport,
        {
          selector:
            "ImportExpression[source.value=/^(react|expo|@react-native-firebase|@notifee|node:)/], CallExpression[callee.name='require'][arguments.0.value=/^(react|expo|@react-native-firebase|@notifee|node:)/], TSImportType[source.value=/^(react|expo|@react-native-firebase|@notifee|node:)/]",
          message:
            "Core cannot load or reference a framework, native SDK or Node runtime.",
        },
      ],
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "react",
                "react-native",
                "expo*",
                "@react-native-firebase/*",
                "@notifee/*",
                "react-native-onesignal",
                "node:*",
              ],
              message:
                "Core must remain independent of frameworks, platforms and SDKs.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["packages/adapters/**/src/**/*.{ts,tsx}"],
    ignores: entries,
    rules: {
      "no-restricted-syntax": [
        "error",
        ...restrictions,
        reexport,
        {
          selector:
            "ImportDeclaration[importKind!='type'][source.value=/^(expo|react-native|@react-native-firebase|@notifee)/], ImportExpression[source.value=/^(expo|react-native|@react-native-firebase|@notifee)/], ExportNamedDeclaration[exportKind!='type'][source.value=/^(expo|react-native|@react-native-firebase|@notifee)/], CallExpression[callee.name='require'][arguments.0.value=/^(expo|react-native|@react-native-firebase|@notifee)/]",
          message:
            "Adapters accept injected SDKs; SDK imports must be type-only.",
        },
      ],
    },
  },
  {
    // Declaration merging needs an interface, so the binding's Register is
    // one, and so is every augmentation of it: the consumer type test's and
    // every example's.
    files: [
      "packages/react/src/types/Register.ts",
      "tests/types/react.tsx",
      "examples/*/src/types/Register.d.ts",
    ],
    rules: {
      "@typescript-eslint/consistent-type-definitions": "off",
      "@typescript-eslint/no-empty-object-type": "off",
    },
  },
  {
    files: ["packages/react/src/**/*.{ts,tsx}", "examples/*/**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks },
    rules: { ...reactHooks.configs.recommended.rules },
  },
);

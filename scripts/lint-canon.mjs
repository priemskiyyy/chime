import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { ESLint } from "eslint";
import { workspace } from "./packages.mjs";

// Canon is a private package, so its rules come from a checkout of the owner: ASSAY_CANON=~/canon pnpm lint:canon

const checkout = process.env.ASSAY_CANON;

if (checkout === undefined) {
  console.error(
    "Set ASSAY_CANON to a built checkout of priemskiyyy/canon, for example ASSAY_CANON=~/canon pnpm lint:canon",
  );
  process.exit(1);
}

const entry = path.join(checkout, "packages/eslint-config/dist/configs.js");

if (!existsSync(entry)) {
  console.error(`${entry} does not exist. Build Canon first: pnpm build`);
  process.exit(1);
}

const { base, formatting, library, node, typeChecked, typescript } =
  await import(pathToFileURL(entry).href);

const sources = ["packages/**/src/**/*.{ts,tsx}"];
const FIXABLE = ["import-x/order", "@typescript-eslint/array-type"];

const eslint = new ESLint({
  cwd: workspace,
  // Only what cannot change a meaning. The other fixes rewrite types that users extend.
  fix:
    process.argv.includes("--fix") &&
    (({ ruleId }) => FIXABLE.includes(ruleId)),
  overrideConfigFile: true,
  overrideConfig: [
    {
      ignores: [
        "**/dist/**",
        "**/node_modules/**",
        "**/.expo/**",
        ".artifacts/**",
        "coverage/**",
        "tasks/**",
        "docs/.vitepress/**",
        "examples/*/{ios,android}/**",
        // An application of its own.
        "evals/{app,hidden,solution}/**",
        // Wrong on purpose.
        "**/*.contracts.{ts,tsx}",
        "tests/types/**",
      ],
    },
    ...base,
    ...typescript(),
    ...typeChecked({ tsconfigRootDir: workspace, files: sources }),
    ...library({
      files: sources,
      entryPoints: [
        "packages/*/src/index.ts",
        "packages/adapters/*/src/index.ts",
        "packages/core/src/{mock,protocol,testing}.ts",
      ],
    }),
    ...node({ files: ["scripts/**/*.mjs", "evals/*.mjs", "*.config.js"] }),
    formatting,
    {
      files: ["scripts/**/*.mjs", "evals/*.mjs"],
      rules: {
        // They print what they found.
        "no-console": "off",
        // They read files of this repository, which nobody else writes.
        "regexp/no-contradiction-with-assertion": "off",
        "regexp/no-super-linear-backtracking": "off",
        "regexp/no-unused-capturing-group": "off",
        "regexp/no-useless-non-capturing-group": "off",
        "regexp/optimal-quantifier-concatenation": "off",
        "regexp/prefer-quantifier": "off",
        "regexp/use-ignore-case": "off",
      },
    },
    {
      rules: {
        // A union ends in assertUnreachable, where the last member is known already, and a caller in JavaScript can hand over what the types forbid.
        "@typescript-eslint/no-unnecessary-condition": "off",
        // A public type says what it is, and does not lean on the default of another one.
        "@typescript-eslint/no-unnecessary-type-arguments": "off",
        // The parts of the public API and the carve-outs say what they return, or the packed types follow the code.
        "canon/no-unnecessary-type-annotations": "off",
        // The names were there before Canon, and `ready`, `active` or `refreshing` read well without a prefix.
        "@typescript-eslint/naming-convention": "off",
        // An SDK is a type here and nothing more, so its enums are compared with the numbers they stand for.
        "@typescript-eslint/no-unsafe-enum-comparison": "off",
        // A port and a consumer's method answer with a promise, also when there is nothing to wait for, so that a throw becomes a rejection.
        "@typescript-eslint/require-await": "off",
        // JSON has any key.
        "@typescript-eslint/consistent-indexed-object-style": "off",
        // It asks for what is there before it asks for what it holds, which reads as two questions.
        "@typescript-eslint/prefer-optional-chain": "off",
        // The executor hands the answer on, so that a throw before it rejects as well.
        "no-promise-executor-return": "off",
        // Private helpers with one or two callers each, which name what they pass.
        "canon/no-boolean-parameters": "off",
        // It resolves a value that is there already, and calls nothing that could throw.
        "canon/no-promise-resolve-call": "off",
        // What is left over is one answer on purpose, which the last return names.
        "canon/no-partial-union-checks": "off",
      },
    },
    {
      // Both reverse or empty a list of their own.
      files: [
        "packages/core/src/testing/testNotificationAdapter.ts",
        "packages/core/src/utils/common/Lifetime.ts",
      ],
      rules: { "canon/no-array-mutation": "off" },
    },
    {
      // The oldest key is the first one that a Map gives, and there is no other way to ask for it.
      files: ["packages/core/src/utils/internal/runtime/OccurrenceLedger.ts"],
      rules: { "no-unreachable-loop": "off" },
    },
    {
      // The queue holds the validated interactions of one schema, and reads only what they have in common.
      files: [
        "packages/core/src/utils/internal/interactions/InteractionCoordinator.ts",
      ],
      rules: { "canon/prefer-distributive-union-utilities": "off" },
    },
    {
      // iOS can answer with a status that Expo's enum does not have yet, and it reads as unknown.
      files: ["packages/adapters/expo/src/utils/getPermission.ts"],
      rules: { "canon/no-open-domain-lookup": "off" },
    },
    {
      // Declaration merging needs an interface.
      files: ["packages/react/src/types/Register.ts"],
      rules: {
        "canon/no-interfaces": "off",
        "@typescript-eslint/no-empty-object-type": "off",
      },
    },
    {
      // Chime's calls resolve with results, so a rejection there is a bug, and the example logs it.
      files: ["examples/expo/src/utils/settle.ts"],
      rules: { "canon/no-swallowed-errors": "off", "no-console": "off" },
    },
    {
      files: ["**/*.test.{ts,tsx}", "**/*.fixture.{ts,tsx}"],
      rules: {
        // They sort and empty lists of their own.
        "canon/no-array-mutation": "off",
        // What is swallowed there is a rejection that the test asks for by other means.
        "canon/no-swallowed-errors": "off",
        // It reads the envelope out of the data of a fake, whatever that holds.
        "@typescript-eslint/no-base-to-string": "off",
        "@typescript-eslint/no-unnecessary-type-conversion": "off",
        "@typescript-eslint/no-inferrable-types": "off",
        // A spy is looked at, and not called.
        "@typescript-eslint/unbound-method": "off",
        // The name of a schema stands for its type.
        "@typescript-eslint/no-unused-vars": "off",
        // A step that has nothing left to do says so.
        "no-useless-return": "off",
        "no-nested-ternary": "off",
        "regexp/no-useless-character-class": "off",
        // The survey prints what it found.
        "no-console": "off",
      },
    },
  ],
});

const results = await eslint.lintFiles(["."]);

await ESLint.outputFixes(results);

const { format } = await eslint.loadFormatter("stylish");
const output = await format(results);

if (output !== "") {
  console.log(output);
}

if (
  results.some(
    ({ errorCount, warningCount }) => errorCount > 0 || warningCount > 0,
  )
) {
  process.exit(1);
}

console.log(`${results.length} files follow Canon.`);

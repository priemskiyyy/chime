import assert from "node:assert/strict";
import { writeFile, unlink } from "node:fs/promises";
import { ESLint } from "eslint";

const eslint = new ESLint();

const base = "tests/types/lint-probe.ts";
const core = "packages/core/src/lint-probe.ts";
const adapter = "packages/adapters/expo/src/lint-probe.ts";
const react = "packages/react/src/lint-probe.tsx";
const example = "examples/expo/src/lint-probe.tsx";

const syntax = "no-restricted-syntax";

// Every rule of the shared configuration, linted once in a file that no override touches.
const generic = [
  ["export const value: any = 1;", "@typescript-eslint/no-explicit-any"],
  ["export const value = 1 as number;", syntax, "Narrow, annotate"],
  ["export const value = [1] as const;", syntax, "Narrow, annotate"],
  ["export const value = <number>1;", syntax, "Narrow, annotate"],
  ["export const value = document.body!;", syntax, "Return early"],
  ["export enum Value { Ready }", syntax, "discriminated union"],
  ["switch (1) { default: break; }", syntax, "exhaustive never"],
  ["void Promise.resolve();", syntax, "Handle the promise"],
  ["export let value = 0; value ||= 1;", syntax, "explicit assignment"],
  ["export let value = 0; value &&= 1;", syntax, "explicit assignment"],
  ["export let value; value ??= 1;", syntax, "explicit assignment"],
  ["export type Value = { readonly id: string };", syntax, "frozen values"],
  ["export type Value = { readonly [key: string]: string };", syntax, "frozen"],
  ["export class Value { readonly id = 1; }", syntax, "private owner"],
  [
    "export class Value { constructor(readonly id: string) {} }",
    syntax,
    "private owner",
  ],
  ['export type Value = { readonly [K in "a"]: string };', syntax, "mapped"],
  ["export type Value = readonly string[];", syntax, "ordinary array"],
  ["export type Value = ReadonlyArray<string>;", syntax, "ordinary types"],
  ["export * from 'src/index';", syntax, "public exports"],
  ["export type Value = { objectId: string };", syntax, "Group identifiers"],
  ["export type Value = { createdAt: number };", syntax, "Group identifiers"],
  ["export type Value = { timeoutMs: number };", syntax, "Group identifiers"],
  ["export const run = () => {}; run() && run();", syntax, "explicit if"],
  [
    "export function value(flag: boolean) { return flag ? 1 : 2; }",
    syntax,
    "Return early from an if",
  ],
  [
    "export const value = (flag: boolean) => flag ? 1 : 2;",
    syntax,
    "Use a block",
  ],
  ["import { value } from './value';", syntax, "src/ or public package"],
  ["export const value = import('./value');", syntax, "dynamic imports"],
  ["export type Value = import('./value').Value;", syntax, "imported types"],
  ["export { value } from './value';", syntax, "entry points"],
  ["export const value = [1].filter(Boolean).map(String);", syntax, "flatMap"],
  [
    "export const value = new AbortController().signal.throwIfAborted();",
    syntax,
    "signal.aborted",
  ],
  ["export const value = AbortSignal.timeout(1);", syntax, "AbortController"],
  [
    "// eslint-disable-next-line no-restricted-syntax\nexport const value = 1 as number;",
    syntax,
    "Narrow, annotate",
  ],
  [
    "export interface Value { id: string }",
    "@typescript-eslint/consistent-type-definitions",
  ],
  ["Promise.resolve(1);", "@typescript-eslint/no-floating-promises"],
  [
    "export const value = () => { [1].forEach(async () => {}); };",
    "@typescript-eslint/no-misused-promises",
  ],
  [
    "declare const input: any; export const value = input;",
    "@typescript-eslint/no-unsafe-assignment",
  ],
  [
    "declare const input: any; export const value = Math.abs(input);",
    "@typescript-eslint/no-unsafe-argument",
  ],
  [
    "declare const input: any; export const value = input();",
    "@typescript-eslint/no-unsafe-call",
  ],
  [
    "declare const input: any; export const value = input.property;",
    "@typescript-eslint/no-unsafe-member-access",
  ],
  [
    "declare const input: any; export const value = () => input;",
    "@typescript-eslint/no-unsafe-return",
  ],
  ["if (true) console.log(1);", "curly"],
  [
    "export function value(flag: boolean) { if (flag) { return 1; } else { return 2; } }",
    "no-else-return",
  ],
  [
    "export const value = (flag: boolean) => {\n  const next = flag;\n  return next;\n};\n",
    "padding-line-between-statements",
  ],
];

// What each override adds, in the files it governs.
const overrides = [
  [
    core,
    "import React from 'react';\nexport const value = React;",
    "no-restricted-imports",
  ],
  [
    core,
    "export const value = import('expo-notifications');",
    syntax,
    "Core cannot load",
  ],
  [
    core,
    "export const value = require('node:fs');",
    syntax,
    "Core cannot load",
  ],
  [
    core,
    "export type Value = import('react').ReactNode;",
    syntax,
    "Core cannot load",
  ],
  [core, "export { value } from 'src/value';", syntax, "entry points"],
  [
    adapter,
    "import * as Expo from 'expo-notifications';\nexport const value = Expo;",
    syntax,
    "type-only",
  ],
  [
    adapter,
    "export const value = import('expo-notifications');",
    syntax,
    "type-only",
  ],
  [
    adapter,
    "export const value = require('react-native');",
    syntax,
    "type-only",
  ],
  [adapter, "export { value } from 'expo-notifications';", syntax, "type-only"],
  [adapter, "export { value } from 'src/value';", syntax, "entry points"],
  [react, "export { value } from 'src/value';", syntax, "entry points"],
  [
    react,
    "import { useState } from 'react';\nexport const value = (flag: boolean) => {\n  if (flag) {\n    useState(0);\n  }\n};\n",
    "react-hooks/rules-of-hooks",
  ],
  [
    example,
    "import { useState } from 'react';\nexport const value = (flag: boolean) => {\n  if (flag) {\n    useState(0);\n  }\n};\n",
    "react-hooks/rules-of-hooks",
  ],
  // Each override replaces the shared selectors, so it must carry them.
  [core, "export const value = 1 as number;", syntax, "Narrow, annotate"],
  [adapter, "export const value = 1 as number;", syntax, "Narrow, annotate"],
  [react, "export const value = 1 as number;", syntax, "Narrow, annotate"],
];

const accepted = [
  [base, "export const value: unknown = 1;"],
  [base, "export const value = (input: unknown) => typeof input;"],
  [base, "export type Value = () => void;"],
  [base, "export type Subscribe = (listener: () => void) => () => void;"],
  [base, "export const value = (): void => {};"],
  [base, "export const value = async (): Promise<void> => {};"],
  [
    base,
    "export const value: (input: string) => void | Promise<void> = () => {};",
  ],
  [
    core,
    "export const value = (present: boolean) => {\n  if (present) {\n    return 1;\n  }\n\n  return 0;\n};\n",
  ],
  [
    adapter,
    "import type * as Expo from 'expo-notifications';\nexport type Value = typeof Expo;",
  ],
  ["packages/core/src/index.ts", "export { value } from 'src/value';"],
  [
    "examples/expo/src/types/Register.d.ts",
    "declare module 'x' { interface Register {} }",
  ],
];

const lint = async (file, code) => {
  const [result] = await eslint.lintText(code, { filePath: file });

  assert.equal(
    result.messages.some((message) => message.fatal),
    false,
    `${file}: parser failure in ${code}`,
  );

  return result.messages;
};

const files = [base, core, adapter, react, example];
const created = [];
let verified = 0;

try {
  for (const file of files) {
    await writeFile(file, "export {};\n", { flag: "wx" });
    created.push(file);
  }

  for (const [file, code, ruleId, text = ""] of [
    ...generic.map((probe) => [base, ...probe]),
    ...overrides,
  ]) {
    const messages = await lint(file, code);

    assert.ok(
      messages.some(
        (message) =>
          message.ruleId === ruleId && message.message.includes(text),
      ),
      `${file}: ${ruleId} ${text} did not reject ${code}`,
    );
    verified += 1;
  }

  for (const [file, code] of accepted) {
    const messages = await lint(file, code);

    assert.deepEqual(
      messages.map((message) => `${message.ruleId}: ${message.message}`),
      [],
      `${file}: lint rejected the allowed construct ${code}`,
    );
    verified += 1;
  }

  console.log(`Verified ${verified} lint probes.`);
} finally {
  for (const file of created) {
    await unlink(file);
  }
}

import { expect, test } from "vitest";

import type { DiagnosticCode } from "src/types/DiagnosticCode";
import { Diagnostics } from "src/utils/internal/diagnostics/Diagnostics";

test("nothing is kept when the history is off, yet every entry is counted and announced", () => {
  const diagnostics = new Diagnostics(0, () => 10);
  const announced: string[] = [];
  let notified = 0;

  diagnostics.on((entry) => {
    announced.push(entry.code);
  });
  diagnostics.subscribe(() => {
    notified += 1;
  });
  diagnostics.record("initial.failed");
  diagnostics.record("observer.failed");

  expect(diagnostics.get().sequence).toBe(2);
  expect(diagnostics.get().history).toEqual([]);
  expect(announced).toEqual(["initial.failed", "observer.failed"]);
  expect(notified).toBe(2);
});

test("only the latest entries are kept, each frozen with its clock time", () => {
  let time = 100;
  const diagnostics = new Diagnostics(2, () => time);

  const codes: DiagnosticCode[] = [
    "interaction.completed",
    "interaction.expired",
    "interaction.failed",
  ];

  for (const code of codes) {
    time += 1;
    diagnostics.record(code);
  }

  const { history, sequence } = diagnostics.get();

  expect(sequence).toBe(3);
  expect(history).toEqual([
    { code: "interaction.expired", sequence: 2, timestamp: 102 },
    { code: "interaction.failed", sequence: 3, timestamp: 103 },
  ]);
  expect(Object.isFrozen(history)).toBe(true);
  expect(Object.isFrozen(history[0])).toBe(true);
});

test("an earlier snapshot never changes after later entries", () => {
  const diagnostics = new Diagnostics(5, () => 0);

  diagnostics.record("interaction.completed");

  const before = diagnostics.get();

  diagnostics.record("interaction.expired");

  expect(before.history.map((entry) => entry.code)).toEqual([
    "interaction.completed",
  ]);
  expect(diagnostics.get().history.map((entry) => entry.code)).toEqual([
    "interaction.completed",
    "interaction.expired",
  ]);
});

test("a removed observer hears nothing, and a closed recorder ignores every entry", () => {
  const diagnostics = new Diagnostics(5, () => 0);
  const announced: string[] = [];

  const stop = diagnostics.on((entry) => {
    announced.push(entry.code);
  });

  diagnostics.record("operation.submitted");
  stop();
  diagnostics.record("operation.unknown");
  diagnostics.close();
  diagnostics.record("observer.failed");

  expect(announced).toEqual(["operation.submitted"]);
  expect(diagnostics.get().sequence).toBe(2);
  expect(diagnostics.get().history).toHaveLength(2);
});

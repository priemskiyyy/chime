import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const workspace = fileURLToPath(new URL("..", import.meta.url));

const mutations = [
  {
    name: "Adapter capability conformance",
    file: "packages/adapters/onesignal/src/oneSignal.ts",
    before: '        "push.refresh",',
    after: "",
    test: "packages/adapters/onesignal/src/conformance.test.ts",
    pattern: "construction is cold",
  },
  {
    name: "Core generation fence",
    file: "packages/core/src/utils/Chime.ts",
    before:
      "generation === this.#acquisition.generation &&\n      !this.#disposal.signal.aborted",
    after: "!this.#disposal.signal.aborted",
    test: "packages/core/src/utils/Chime.recovery.test.ts",
    pattern: "failed startup generation",
  },
  {
    name: "Interaction expiry fence",
    file: "packages/core/src/utils/internal/interactions/InteractionCoordinator.ts",
    before:
      "      if (isExpired(record.admission.expires, this.#options.now())) {\n        this.#expire(record);\n        this.#publish();\n        continue;",
    after:
      "      if (false) {\n        this.#expire(record);\n        this.#publish();\n        continue;",
    test: "packages/core/src/utils/Chime.interactions.test.ts",
    pattern: "queue capacity and expiry",
  },
  {
    name: "Consumer scope invalidation",
    file: "packages/core/src/utils/internal/interactions/InteractionCoordinator.ts",
    before: "!next.ready || scope !== consumer.scope;",
    after: "!next.ready;",
    test: "packages/core/src/utils/Chime.foreground.test.ts",
    pattern: "scope replacement fences",
  },
  {
    name: "Combine interaction authority",
    file: "packages/core/src/utils/combine.ts",
    before: "          interaction: noop,\n",
    after: "",
    test: "packages/core/src/utils/combine.test.ts",
    pattern: "transport interaction is dropped",
  },
  {
    name: "Native uncertainty fence",
    file: "packages/core/src/utils/internal/operations/Lane.ts",
    before: 'if (this.#unresolved) {\n      return { status: "blocked" };',
    after: 'if (false) {\n      return { status: "blocked" };',
    test: "packages/core/src/utils/Chime.reconciliation.test.ts",
    pattern: "native timeout is unknown",
  },
  {
    name: "Queued cancellation",
    file: "packages/core/src/utils/internal/operations/Lane.ts",
    before:
      'if (turn.status === "failed") {\n        return { status: "refused", error: turn.error };\n      }\n\n      return execution;',
    after:
      'if (false) {\n        return { status: "refused", error: turn.error };\n      }\n\n      return execution;',
    test: "packages/core/src/utils/Chime.recovery.test.ts",
    pattern: "cancellation and deadlines",
  },
  {
    name: "Permission gate",
    file: "packages/core/src/utils/internal/operations/NativeOperations.ts",
    before: "if (!(await this.#options.readDenied(guard, baseline))) {",
    after: "if (true) {",
    test: "packages/core/src/utils/Chime.gate.test.ts",
    pattern: "a denied permission fails display",
  },
  {
    name: "Stale permission cache",
    file: "packages/core/src/utils/internal/permissions/PermissionStore.ts",
    before:
      "    if (!this.#options.supported) {\n      return false;\n    }\n\n    const read = await waitFor(",
    after:
      '    if (!this.#options.supported) {\n      return false;\n    }\n\n    if (this.get().status !== "uninitialized" && this.get().authorization !== "denied") {\n      return false;\n    }\n\n    const read = await waitFor(',
    test: "packages/core/src/world/world.fuzz.test.ts",
    pattern: "the world is the oracle",
  },
  {
    name: "Denial newer than the command",
    file: "packages/core/src/utils/internal/permissions/PermissionStore.ts",
    before: "      this.#commits > baseline &&\n",
    after: "",
    test: "packages/core/src/world/world.findings.test.ts",
    pattern: "snapshot taken while a prompt was open",
  },
  {
    name: "Permission gate bound",
    file: "packages/core/src/utils/internal/permissions/PermissionStore.ts",
    before: '    if (read.status === "failed") {\n      return false;\n    }',
    after: '    if (read.status === "failed") {\n      return true;\n    }',
    test: "packages/core/src/utils/Chime.gate.test.ts",
    pattern: "gate's bound",
  },
  {
    name: "Transient inactive keeps a running handler",
    file: "packages/core/src/utils/internal/runtime/Ingress.ts",
    before:
      'if (this.#execution.visibility === "inactive") {\n      this.#options.interactions.enable("held");',
    after:
      'if (this.#execution.visibility === "inactive") {\n      this.#options.interactions.enable("abandoned");',
    test: "packages/core/src/utils/Chime.execution.test.ts",
    pattern: "turns inactive and back completes",
  },
  {
    name: "Badge write settled only by a later read",
    file: "packages/core/src/utils/internal/operations/BadgeStore.ts",
    before: "generation <= unknown.after",
    after: "false",
    test: "packages/core/src/utils/Chime.badge.test.ts",
    pattern: "began before the write timed out",
  },
];

const run = (mutation) =>
  spawnSync(
    "pnpm",
    [
      "exec",
      "vitest",
      "run",
      mutation.test,
      "--testNamePattern",
      mutation.pattern,
      "--testTimeout",
      "1000",
    ],
    { cwd: workspace, encoding: "utf8", timeout: 30_000 },
  );

for (const mutation of mutations) {
  const source = readFileSync(mutation.file, "utf8");

  assert(
    source.includes(mutation.before),
    `${mutation.name}: source changed; update the mutation deliberately.`,
  );

  const baseline = run(mutation);

  assert.equal(
    baseline.status,
    0,
    `${mutation.name}: baseline failed.\n${baseline.stdout}\n${baseline.stderr}`,
  );

  const changed = source.replace(mutation.before, mutation.after);

  try {
    writeFileSync(mutation.file, changed);

    const result = run(mutation);

    assert.notEqual(
      result.status,
      0,
      `${mutation.name}: the regression test did not catch the fault.`,
    );
    assert(
      /Failed Tests/.test(result.stdout + result.stderr),
      `${mutation.name}: failure must be a test assertion, not a parse failure.\n${result.stdout}\n${result.stderr}`,
    );
    console.log(`Detected: ${mutation.name}`);
  } finally {
    assert.equal(
      readFileSync(mutation.file, "utf8"),
      changed,
      `${mutation.name}: concurrent source edit detected; restore manually.`,
    );
    writeFileSync(mutation.file, source);
  }
}

console.log(`Verified ${mutations.length} targeted faults; source restored.`);

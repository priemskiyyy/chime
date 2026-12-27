// Each one is a mistake that a test has to notice. `find` has to fit exactly one place in its file.
export const mutants = [
  {
    file: "packages/adapters/onesignal/src/oneSignal.ts",
    find: '        "push.refresh",',
    replace: "",
    describes: "push.refresh implemented and not declared by OneSignal",
  },
  {
    file: "packages/core/src/utils/Chime.ts",
    find: "generation === this.#acquisition.generation &&\n      !this.#disposal.signal.aborted",
    replace: "!this.#disposal.signal.aborted",
    describes: "a callback of a failed start reaching the next one",
  },
  {
    file: "packages/core/src/utils/internal/interactions/InteractionCoordinator.ts",
    find: "      if (isExpired(record.admission.expires, this.#options.now())) {\n        this.#expire(record);\n        this.#publish();\n        continue;",
    replace:
      "      if (false) {\n        this.#expire(record);\n        this.#publish();\n        continue;",
    describes: "an expired press given to the consumer",
  },
  {
    file: "packages/core/src/utils/internal/interactions/InteractionCoordinator.ts",
    find: "!next.ready || scope !== consumer.scope;",
    replace: "!next.ready;",
    describes: "a running handler of the last scope going on in the next",
  },
  {
    file: "packages/core/src/utils/combine.ts",
    find: "          interaction: noop,\n",
    replace: "",
    describes: "a press of the transport delivered beside the presenter's",
  },
  {
    file: "packages/core/src/utils/internal/operations/Lane.ts",
    find: 'if (this.#unresolved) {\n      return { status: "blocked" };',
    replace: 'if (false) {\n      return { status: "blocked" };',
    describes: "a second command for an id whose first one is still unknown",
  },
  {
    file: "packages/core/src/utils/internal/operations/Lane.ts",
    find: 'if (turn.status === "failed") {\n        return { status: "refused", error: turn.error };\n      }\n\n      return execution;',
    replace:
      'if (false) {\n        return { status: "refused", error: turn.error };\n      }\n\n      return execution;',
    describes: "a cancelled caller waiting for its turn",
  },
  {
    file: "packages/core/src/utils/internal/operations/NativeOperations.ts",
    find: "if (!(await this.#options.readDenied(guard, baseline))) {",
    replace: "if (true) {",
    describes: "a display submitted although the permission is denied",
  },
  {
    file: "packages/core/src/utils/internal/permissions/PermissionStore.ts",
    find: "    if (!this.#options.supported) {\n      return false;\n    }\n\n    const read = await waitFor(",
    replace:
      '    if (!this.#options.supported) {\n      return false;\n    }\n\n    if (this.get().status !== "uninitialized" && this.get().authorization !== "denied") {\n      return false;\n    }\n\n    const read = await waitFor(',
    describes: "the gate trusting an authorized snapshot",
  },
  {
    file: "packages/core/src/utils/internal/permissions/PermissionStore.ts",
    find: "      this.#commits > baseline &&\n",
    replace: "",
    describes: "a command refused by a denial older than itself",
  },
  {
    file: "packages/core/src/utils/internal/permissions/PermissionStore.ts",
    find: '    if (read.status === "failed") {\n      return false;\n    }',
    replace: '    if (read.status === "failed") {\n      return true;\n    }',
    describes: "a silent permission read taken for a denial",
  },
  {
    file: "packages/core/src/utils/internal/runtime/Ingress.ts",
    find: 'if (this.#execution.visibility === "inactive") {\n      this.#options.interactions.enable("held");',
    replace:
      'if (this.#execution.visibility === "inactive") {\n      this.#options.interactions.enable("abandoned");',
    describes: "a handler abandoned when a system dialog opens",
  },
  {
    file: "packages/core/src/utils/internal/operations/BadgeStore.ts",
    find: "generation <= unknown.after",
    replace: "false",
    describes: "an unknown badge write settled by a read from before it",
  },
];

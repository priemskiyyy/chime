// Each one is a mistake that a test has to notice. `find` has to fit exactly one place in its file.
export const mutants = [
  {
    file: "packages/core/src/mock/createMock.ts",
    find: "`${prefix}-${run}-${sequence}`",
    replace: "`${prefix}-${sequence}`",
    describes: "the mock giving a press the id of one from the last launch",
  },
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
    find: "    if (this.#attempt !== null) {\n      this.#invalidate();\n    } else if (dropped.length > 0) {",
    replace: "    if (dropped.length > 0) {",
    describes: "a running handler of the last scope going on in the next",
  },
  {
    file: "packages/core/src/utils/internal/interactions/InteractionCoordinator.ts",
    find: "      left === null\n        ? []\n        : [...this.#records.values()].filter((record) => record.scope === left);",
    replace: "      [];",
    describes: "a press that waits for one person given to the next",
  },
  {
    file: "packages/core/src/utils/internal/interactions/InteractionCoordinator.ts",
    find: "      left === null\n        ? []\n        : [...this.#records.values()].filter((record) => record.scope === left);",
    replace:
      "      [...this.#records.values()].filter((record) => record.scope === left);",
    describes:
      "a press from before anybody was known, dropped when somebody comes",
  },
  {
    file: "packages/core/src/utils/internal/interactions/InteractionCoordinator.ts",
    find: "    record.scope = this.#scope;\n",
    replace: "",
    describes: "a press that one person's handler began, kept for the next",
  },
  {
    file: "packages/core/src/utils/internal/interactions/InteractionCoordinator.ts",
    find: "    this.#enter(options.scope ?? null);\n",
    replace: "",
    describes:
      "a new consumer for the next person that finds the presses of the last",
  },
  {
    file: "packages/core/src/utils/internal/interactions/InteractionCoordinator.ts",
    find: '    dropped.forEach(() => this.#options.report("interaction.dropped"));',
    replace: '      this.#options.report("interaction.expired");',
    describes:
      "a press of the last person that left, told as one that was too old",
  },
  {
    file: "packages/react/src/hooks/internal/createConsumerSlot.ts",
    find: "      current.registration?.update({ ready: false, scope: options.scope });\n",
    replace: "",
    describes:
      "a press right after a commit that belongs to the person before it",
  },
  {
    file: "packages/react/src/hooks/internal/createConsumerSlot.ts",
    find: "    if (current !== null && current.chime === options.chime) {",
    replace: "    if (current !== null) {",
    describes: "a new scope told to the consumer of another Chime",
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
    find: 'this.#opened && this.#execution.phase !== "background",',
    replace: 'this.#opened && this.#execution.interaction !== "unavailable",',
    describes:
      "a press held back while the shade or a system dialog covers the app",
  },
  {
    file: "packages/core/src/utils/internal/runtime/Ingress.ts",
    find: 'this.#opened && this.#execution.phase !== "background",',
    replace: 'this.#opened && this.#execution.phase === "foreground",',
    describes: "a press held back while nobody says where the app is",
  },
  {
    file: "packages/core/src/utils/internal/runtime/Ingress.ts",
    find: 'delivery: control ? "foreground" : "background",',
    replace: 'delivery: "foreground",',
    describes: "a background delivery told as one to the running app",
  },
  {
    file: "packages/core/src/utils/internal/operations/BadgeStore.ts",
    find: "generation <= unknown.after",
    replace: "false",
    describes: "an unknown badge write settled by a read from before it",
  },
  {
    file: "packages/core/src/utils/internal/operations/BadgeStore.ts",
    find: "    this.#unknown = { write, after: this.#begun, before, marker, settle };\n    this.#store.set(marker);",
    replace:
      "    this.#store.set(marker);\n    this.#unknown = { write, after: this.#begun, before, marker, settle };",
    describes:
      "a read made by whoever hears of an unknown badge write that settles nothing",
  },
  {
    file: "packages/core/src/utils/Chime.ts",
    find: "if (!this.#disposal.signal.aborted && this.#starting === null) {",
    replace: "if (!this.#disposal.signal.aborted) {",
    describes: "a failed start that says failed over the start after it",
  },
  {
    file: "packages/core/src/utils/internal/interactions/InteractionCoordinator.ts",
    find: "    for (const { summary } of expired) {\n      this.#records.delete(summary.id);\n    }\n",
    replace:
      '    for (const { summary } of expired.splice(0)) {\n      this.#records.delete(summary.id);\n      this.#options.report("interaction.expired");\n    }\n',
    describes:
      "a press given to the person who came while an old one was told as expired",
  },
  {
    file: "packages/core/src/utils/internal/interactions/InteractionCoordinator.ts",
    find: "    if (record === null || consumer === null) {\n      return;\n    }\n\n    this.#start(consumer, record);",
    replace:
      "    if (record === null || this.#consumer === null) {\n      return;\n    }\n\n    this.#start(this.#consumer, record);",
    describes:
      "a press given to a consumer that an expired press has just changed",
  },
  {
    file: "packages/core/src/utils/internal/interactions/InteractionCoordinator.ts",
    find: "    if (this.#store.get().length > 0) {\n      this.#publish();\n    }\n",
    replace: "",
    describes: "a queue that still shows presses after the end",
  },
  {
    file: "packages/core/src/utils/internal/interactions/InteractionCoordinator.ts",
    find: "    this.#records.clear();\n\n    // Whoever ends the Chime can do so between the end of a press and the moment the queue tells it.\n    if (this.#store.get().length > 0) {\n",
    replace:
      "    const isEmpty = this.#records.size === 0;\n\n    this.#records.clear();\n\n    if (!isEmpty) {\n",
    describes: "a queue that shows a press which was done as the Chime ended",
  },
  {
    file: "packages/core/src/utils/internal/interactions/InteractionCoordinator.ts",
    find: "    // A subscriber may have disposed the consumer or the Chime, which abandoned this attempt.\n    if (this.#attempt !== attempt) {\n      return;\n    }\n",
    replace: "",
    describes: "a handler started for an attempt that a subscriber has ended",
  },
  {
    file: "packages/core/src/utils/internal/interactions/InteractionCoordinator.ts",
    find: "    if (attempt.waiting !== null) {",
    replace: "    if (false) {",
    describes:
      "an attempt that ended before its handler began, parked as uncertain",
  },
  {
    file: "packages/core/src/utils/internal/interactions/InteractionCoordinator.ts",
    find: "    attempt.waiting = null;\n",
    replace: "",
    describes: "a handler that was stopped as it ran, run again by itself",
  },
  {
    file: "packages/core/src/utils/internal/interactions/InteractionCoordinator.ts",
    find: "    if (this.#records.size >= this.#options.capacity) {",
    replace: "    if (this.#records.size > this.#options.capacity) {",
    describes: "a queue that holds one press more than its capacity",
  },
  {
    file: "packages/core/src/utils/internal/interactions/InteractionCoordinator.ts",
    find: 'if (record.summary.state === "uncertain" && options.uncertain !== true) {',
    replace: "if (false) {",
    describes: "an uncertain press replayed without saying so",
  },
  {
    file: "packages/core/src/utils/internal/interactions/InteractionCoordinator.ts",
    find: '        state: timedOut ? "uncertain" : "failed",',
    replace: '        state: "failed",',
    describes: "a handler out of time that says it had no effect",
  },
  {
    file: "packages/core/src/utils/internal/operations/Lane.ts",
    find: '    if (this.#options.signal.aborted) {\n      return "DISPOSED";\n    }\n',
    replace: "",
    describes: "a command that reaches the SDK after the end",
  },
  {
    file: "packages/core/src/utils/internal/operations/Lane.ts",
    find: '    if (signal?.aborted) {\n      return "CANCELLED";\n    }\n',
    replace: "",
    describes: "a cancelled command that reaches the SDK",
  },
  {
    file: "packages/core/src/utils/internal/operations/Lane.ts",
    find: '    if (remaining === 0) {\n      return "TIMEOUT";\n    }\n',
    replace: "",
    describes: "a command out of time that reaches the SDK",
  },
  {
    file: "packages/core/src/utils/internal/operations/getRemaining.ts",
    find: "Math.max(0, Math.min(timeout, deadline - now))",
    replace: "Math.max(0, deadline - now)",
    describes: "a clock that is set back and stretches a timeout",
  },
  {
    file: "packages/core/src/utils/Chime.ts",
    find: "    if (this.#disposal.signal.aborted) {\n      return;\n    }\n\n    this.#ingress.interaction(this.#options.adapter.descriptor.id, press);",
    replace:
      '    if (this.#disposal.signal.aborted || this.#status.get().state === "failed") {\n      return;\n    }\n\n    this.#ingress.interaction(this.#options.adapter.descriptor.id, press);',
    describes: "a launch press dropped because the start has failed",
  },
  {
    file: "packages/core/src/utils/Chime.ts",
    find: "this.#unopened = !isInFront && openings === this.#openings;",
    replace: "this.#unopened = false;",
    describes:
      "a launch press never asked for again when a push had started the app",
  },
  {
    file: "packages/core/src/utils/Chime.ts",
    find: 'const isInFront = this.#execution.phase === "foreground";',
    replace: 'const isInFront = this.#execution.interaction !== "unavailable";',
    describes: "a launch press asked for twice in an app that a dialog covers",
  },
  {
    file: "packages/core/src/utils/Chime.ts",
    find: "openings === this.#openings;\n          this.#readOpened();",
    replace: "openings === this.#openings;",
    describes:
      "an app opened while its launch press was read, and not asked again",
  },
  {
    file: "packages/core/src/utils/Chime.ts",
    find: "!isInFront && openings === this.#openings;",
    replace: "!isInFront;",
    describes:
      "a launch press asked for a third time, after it was asked for in front",
  },
  {
    file: "packages/core/src/utils/Chime.ts",
    find: "    this.#unopened = false;\n    this.#openings += 1;\n",
    replace: "    this.#openings += 1;\n",
    describes: "a launch press asked for at every return",
  },
  {
    file: "packages/core/src/utils/Chime.ts",
    find: 'if (!current() || (this.#background === null && !("kind" in event))) {',
    replace: "if (!current() || this.#background === null) {",
    describes: "a press of the background slot dropped without a handler",
  },
  {
    file: "packages/core/src/utils/internal/runtime/BackgroundRunner.ts",
    find: '    if (handler === null) {\n      this.#options.fail(\n        new ChimeError({\n          code: "BACKGROUND_HANDLER_MISSING",\n          operation: "background",\n        }),\n      );\n',
    replace: "    if (handler === null) {\n",
    describes: "a background action that nobody handled, in silence",
  },
  {
    file: "packages/core/src/utils/Chime.ts",
    find: "    if (resumed) {\n      this.#permissions.reread().catch(noop);\n    }",
    replace: "",
    describes: "a permission not read again when the app comes back",
  },
  {
    file: "packages/core/src/utils/internal/permissions/PermissionStore.ts",
    find: "(!anew || older?.isAsked !== true)",
    replace: "true",
    describes: "an app that comes back and joins a permission read from before",
  },
  {
    file: "packages/core/src/utils/internal/permissions/PermissionStore.ts",
    find: "(!anew || older?.isAsked !== true)",
    replace: "!anew",
    describes:
      "a permission read twice after a start that the app came back to",
  },
  {
    file: "packages/core/src/utils/internal/permissions/PermissionStore.ts",
    find: "            older?.controller.abort();\n",
    replace: "",
    describes:
      "whoever waits for a permission read that the return has replaced, left waiting",
  },
  {
    file: "packages/core/src/utils/internal/permissions/PermissionStore.ts",
    find: '      return this.#flights.get("read") ?? this.get();',
    replace: "      return this.get();",
    describes: "a command judged by the permission from before the return",
  },
  {
    file: "packages/core/src/utils/internal/permissions/PermissionStore.ts",
    find: "    const { status, authorization } = this.get();",
    replace: "    const { status, authorization } = read.value;",
    describes: "a command refused by a denial that a prompt has just undone",
  },
  {
    file: "packages/core/src/utils/internal/runtime/Ingress.ts",
    find: 'this.#opened && this.#execution.phase !== "background",',
    replace: "this.#opened,",
    describes: "a press handled while the app is behind",
  },
  {
    file: "packages/core/src/utils/internal/runtime/Ingress.ts",
    find: '    if (event.occurrence?.confidence !== "native") {\n      return null;\n    }',
    replace: "    if (event.occurrence === null) {\n      return null;\n    }",
    describes: "an idempotency key made from a guess",
  },
  {
    file: "packages/core/src/utils/internal/runtime/Ingress.ts",
    find: '    if (admitted?.status === "failed") {\n      this.#events.emit("error", { error: admitted.error });\n    }',
    replace: "",
    describes: "a press that the queue refused without a word",
  },
  {
    file: "packages/core/src/utils/internal/runtime/OccurrenceLedger.ts",
    find: '      const cached = event.provenance === "initial";',
    replace: "      const cached = false;",
    describes: "a launch press handled again although it came live before",
  },
  {
    file: "packages/core/src/utils/internal/runtime/OccurrenceLedger.ts",
    find: '        event.occurrence.confidence !== "heuristic" &&\n',
    replace: "",
    describes: "a second real tap on one notification dropped",
  },
  {
    file: "packages/core/src/utils/internal/operations/NativeOperations.ts",
    find: '        if (!isFuture(trigger.at, this.#options.now())) {\n          return { status: "rejected", error: createInvalidTrigger() };\n        }\n',
    replace: "",
    describes: "a schedule whose time passed while it waited, still scheduled",
  },
  {
    file: "packages/react/src/hooks/useNotificationConsumer.ts",
    find: "  useLayoutEffect(() => {\n    if (slot",
    replace: "  useEffect(() => {\n    if (slot",
    describes: "a consumer that follows a render only some time after it",
  },
  {
    file: "packages/react/src/hooks/useNotificationConsumer.ts",
    find: "      register();\n    }\n  }, [slot, chime, ready, scope]);",
    replace:
      "      register();\n    }\n\n    return slot.hide;\n  }, [slot, chime, ready, scope]);",
    describes: "a handler abandoned because Suspense hides its consumer",
  },
  {
    file: "packages/react/src/hooks/useNotificationConsumer.ts",
    find: "    return slot.unmount;\n",
    replace: "",
    describes: "a press given to a consumer that has just left the screen",
  },
  {
    file: "packages/react/src/hooks/useNotificationConsumer.ts",
    find: "    return slot.hide;\n",
    replace: "",
    describes: "a consumer kept by a screen that an Activity hides",
  },
  {
    file: "packages/react/src/hooks/internal/createConsumerSlot.ts",
    find: "    queueMicrotask(() => {\n      if (!isMounted) {\n        close();\n      }\n    });",
    replace: "    close();",
    describes: "an attempt ended while React commits",
  },
  {
    file: "packages/react/src/hooks/internal/createConsumerSlot.ts",
    find: "          registration.dispose();\n\n          return;",
    replace: "          return;",
    describes: "a consumer that left while it registered, and keeps the place",
  },
  {
    file: "packages/react/src/hooks/internal/createConsumerSlot.ts",
    find: "current !== null && isSame(current, options)",
    replace: "false",
    describes: "a consumer registered again although nothing changed",
  },
  {
    file: "packages/react/src/hooks/internal/createConsumerSlot.ts",
    find: "      unmount();\n    },",
    replace: "      close();\n    },",
    describes:
      "a handler abandoned in Strict Mode because Suspense shows its consumer again",
  },
  {
    file: "packages/react/src/hooks/internal/createConsumerSlot.ts",
    find: "      if (!isMounted) {\n        close();\n\n        return;\n      }\n\n      try",
    replace: "      try",
    describes: "a press begun by a screen that was hidden before it registered",
  },
  {
    file: "packages/react/src/hooks/internal/createConsumerSlot.ts",
    find: "      if (!isMounted) {\n        close();\n\n        return;\n      }\n\n      unmount",
    replace: "      unmount",
    describes: "a consumer that leaves and frees its place only a moment later",
  },
  {
    file: "packages/adapters/expo/src/utils/ExpoRegistration.ts",
    find: "      return this.#first ?? this.#parse(token);",
    replace: "      return this.#parse(token);",
    describes: "an older answer that wins over the token just announced",
  },
  {
    file: "packages/adapters/expo/src/utils/ExpoRegistration.ts",
    find: "    if (isFirst) {\n      this.#first = device;\n\n      return;\n    }\n",
    replace: "",
    describes: "the first Expo token emptying the registration",
  },
  {
    file: "packages/adapters/expo/src/utils/ExpoRegistration.ts",
    find: "      if (this.#asking === 0) {\n        this.#first = null;\n      }",
    replace: "",
    describes: "an announced token used for every later answer",
  },
  {
    file: "packages/adapters/expo/src/utils/ExpoRegistration.ts",
    find: "      if (this.#first === null) {\n        throw error;\n      }\n\n      return this.#first;",
    replace: "      throw error;",
    describes: "a token announced and lost with its request",
  },
  {
    file: "packages/adapters/expo/src/expo.ts",
    find: "          if (repeats.seen(interaction, context.now())) {\n            return;\n          }\n",
    replace: "",
    describes: "an action of Expo handled by the task and the listener",
  },
  {
    file: "packages/adapters/firebase/src/utils/getRegistration.ts",
    find: "    token.length === 0\n      ? []\n      : [",
    replace: "    token.length < 0\n      ? []\n      : [",
    describes: "an empty Firebase token given out as an address",
  },
  {
    file: "packages/adapters/firebase/src/firebase.ts",
    find: "            if (!sdk.isDeviceRegisteredForRemoteMessages(messaging)) {",
    replace: "            if (false) {",
    describes: "a Firebase token asked for before the device is registered",
  },
  {
    file: "packages/adapters/notifee/src/notifee.ts",
    find: "        if (categories.length > 0) {",
    replace: "        if (true) {",
    describes: "categories of the application erased by Notifee",
  },
  {
    file: "packages/adapters/notifee/src/notifee.ts",
    find: "          handle(event, delegated).catch(report),",
    replace: "          handle(event, true).catch(report),",
    describes: "a press beside a paused activity taken for a background one",
  },
  {
    file: "packages/adapters/onesignal/src/oneSignal.ts",
    find: '        if (resolution === "delegate-original" || !context.active()) {',
    replace: '        if (resolution === "delegate-original") {',
    describes:
      "a OneSignal notification held back by an application that has ended",
  },
  {
    file: "packages/adapters/onesignal/src/utils/getRegistration.ts",
    find: 'state.optedIn ? "opted-in" : "opted-out"',
    replace: '"opted-in"',
    describes: "a person who opted out told as opted in",
  },
  {
    file: "packages/adapters/expo/src/utils/ExpoRegistration.ts",
    find: "(this.#token === null || this.#first !== null)",
    replace: "this.#token === null",
    describes: "the older of two announced Expo tokens registered",
  },
  {
    file: "packages/core/src/utils/Chime.ts",
    find: 'const isInFront = this.#execution.phase === "foreground";',
    replace: 'const isInFront = this.#execution.phase !== "background";',
    describes:
      "the press that opened an app lost when the Pulse starts after the Chime",
  },
  {
    file: "packages/core/src/utils/Chime.ts",
    find: '(phase === "background" || interaction === "unavailable")',
    replace: 'phase === "background"',
    describes:
      "a prompt that another library opened on iOS, answered and never read",
  },
  {
    file: "packages/core/src/utils/internal/operations/BadgeStore.ts",
    find: '      if (this.#options.signal.aborted) {\n        throw new ChimeError({ code: "DISPOSED", operation: "badge.read" });\n      }\n',
    replace: "",
    describes: "a badge read that reaches the SDK after the end",
  },
  {
    file: "packages/react/src/hooks/internal/createConsumerSlot.ts",
    find: "      if (!isMounted) {\n        close();\n      }\n",
    replace: "      close();\n",
    describes: "a consumer lost after a fast refresh",
  },
  {
    file: "packages/core/src/utils/Chime.ts",
    find: "!isInUse(this.#execution)",
    replace: 'this.#execution.phase !== "foreground"',
    describes: "an app asked for its launch press on its way to the front",
  },
  {
    file: "packages/core/src/utils/Chime.ts",
    find: "    if (this.#disposal.signal.aborted) {\n      return;\n    }\n\n    this.#ingress.interaction(this.#options.adapter",
    replace: "    this.#ingress.interaction(this.#options.adapter",
    describes: "a launch press validated after the end",
  },
  {
    file: "packages/adapters/expo/src/expo.ts",
    find: 'os === "android" ? PRESENT_ON_ANDROID : PRESENT',
    replace: "PRESENT",
    describes: "an Android notification in the foreground made silent",
  },
  {
    file: "packages/adapters/expo/src/expo.ts",
    find: 'const hasBadge = os === "ios"',
    replace: "const hasBadge = true",
    describes: "a badge on Android, where 0 removes every notification",
  },
  {
    file: "packages/core/src/utils/internal/runtime/Ingress.ts",
    find: "#runtime = createRuntimeId();",
    replace: '#runtime = "runtime";',
    describes: "an interaction id used again after a restart",
  },
  {
    file: "packages/core/src/utils/internal/interactions/InteractionCoordinator.ts",
    find: "    if (this.#getIdleConsumer() === null) {\n      return;\n    }\n\n    const record",
    replace: "    const record",
    describes: "an expired press dropped while nobody could take it",
  },
  {
    file: "packages/core/src/utils/common/copyJson.ts",
    find: "Object.getPrototypeOf(prototype) !== null",
    replace: "prototype !== Object.prototype",
    describes: "data of another realm refused",
  },
];

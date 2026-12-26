import { afterEach, expect, test, vi } from "vitest";
import { z } from "zod";

import { createMockAdapter } from "src/mock/createMockAdapter";
import type { ForegroundDecision } from "src/types/ForegroundDecision";
import type { NativeObservation } from "src/types/NativeObservation";
import { Chime } from "src/utils/Chime";
import type { ChimeError } from "src/utils/ChimeError";
import { flushMicrotasks, observation, press } from "src/utils/Chime.fixture";
import { createDeferred } from "src/utils/common/createDeferred";
import { notification } from "src/utils/notification";

const Schema = {
  message: notification({
    schema: z.object({ conversation: z.object({ id: z.string() }) }),
    actions: {
      read: { title: "Read", execution: "background" },
      reply: {
        title: "Reply",
        execution: "foreground",
        input: z.string().trim().min(1),
        text: { placeholder: "Reply", submit: "Send" },
      },
    },
  }),
};

afterEach(() => vi.useRealTimers());

test("a reentrant initial press is captured before readiness and observers do not consume it", async () => {
  const mock = createMockAdapter();

  mock.controls.acquire = (sink) => {
    sink.interaction(press());
  };

  const client = new Chime({ adapter: mock.adapter, schema: Schema });
  const handled: string[] = [];
  const observed: string[] = [];

  client.events.on("interaction", ({ interaction }) => {
    observed.push(interaction.type);
  });

  const consumer = client.interactions.consume(
    (interaction) => {
      handled.push(interaction.data.conversation.id);
    },
    { ready: false },
  );

  await client.start();

  expect(observed).toEqual(["message"]);
  expect(handled).toEqual([]);
  expect(client.interactions.get()).toHaveLength(1);
  consumer.update({ ready: true, scope: "session-1" });
  await flushMicrotasks();

  expect(handled).toEqual(["conversation-1"]);
  expect(client.interactions.get()).toEqual([]);
  client.dispose();
});

test("scope replacement fences a late handler and requires explicit uncertain retry", async () => {
  const mock = createMockAdapter();
  const pending = createDeferred<undefined>();
  const client = new Chime({ adapter: mock.adapter, schema: Schema });
  const signals: AbortSignal[] = [];

  const consumer = client.interactions.consume(
    (_interaction, context) => {
      signals.push(context.signal);

      return pending.promise;
    },
    { ready: true, scope: "a" },
  );

  await client.start();
  mock.interaction(press());
  consumer.update({ ready: true, scope: "b" });
  pending.resolve(undefined);
  await flushMicrotasks();

  const record = client.interactions.get()[0];

  expect(record?.state).toBe("uncertain");
  expect(signals[0]?.aborted).toBe(true);

  if (record === undefined) {
    throw new Error("Missing uncertain interaction");
  }

  expect(await client.interactions.retry(record.id)).toMatchObject({
    status: "failed",
    error: { code: "OUTCOME_UNKNOWN" },
  });
  expect(
    await client.interactions.retry(record.id, { uncertain: true }),
  ).toEqual({ status: "pending" });
  await flushMicrotasks();

  expect(signals).toHaveLength(2);
  expect(client.interactions.get()).toEqual([]);
  client.dispose();
});

test("foreground policy continues originals and uncontrolled remote alerts never produce local duplicates", async () => {
  const mock = createMockAdapter();

  const client = new Chime({
    adapter: mock.adapter,
    schema: Schema,
    foreground: () => ({ action: "present" }),
  });

  await client.start();

  expect(mock.foreground(observation())).toBe("permit-original");
  expect(
    mock.foreground(
      observation({ presentation: "provider-managed-uncontrolled" }),
    ),
  ).toBe("delegate-original");
  expect(mock.submissions).toEqual([]);
  expect(mock.foreground(observation({ payload: "{" }))).toBe(
    "suppress-original",
  );
  expect(mock.foreground(observation({ payload: undefined }))).toBe(
    "delegate-original",
  );
  client.dispose();
});

test("the app's own scheduled notification from an earlier process never asks the foreground policy", async () => {
  const mock = createMockAdapter({ schema: Schema });
  const earlier = new Chime({ adapter: mock.adapter, schema: Schema });

  await earlier.start();
  await earlier.schedule({
    id: "reminder-1",
    type: "message",
    data: { conversation: { id: "conversation-1" } },
    content: { title: "Reminder" },
    trigger: { at: Date.now() + 60_000 },
  });
  earlier.dispose();

  const policy = vi.fn<() => ForegroundDecision>(() => ({
    action: "suppress",
  }));

  const client = new Chime({
    adapter: mock.adapter,
    schema: Schema,
    foreground: policy,
  });

  await client.start();

  expect(mock.fire("reminder-1")).toBe("permit-original");
  expect(policy).not.toHaveBeenCalled();
  expect(
    mock.foreground(observation({ origin: "local", occurrence: null })),
  ).toBe("suppress-original");
  expect(policy).toHaveBeenCalledOnce();
  client.dispose();
});

test("a notification the foreground policy presents carries every action its type declares", async () => {
  const mock = createMockAdapter();

  const client = new Chime({
    adapter: mock.adapter,
    schema: Schema,
    foreground: () => ({ action: "present" }),
  });

  await client.start();
  mock.foreground(observation({ presentation: "application-controlled" }));
  await flushMicrotasks();

  expect(mock.submissions).toHaveLength(1);
  expect(mock.submissions[0]?.actions).toEqual([
    { id: "read", title: "Read", execution: "background" },
    {
      id: "reply",
      title: "Reply",
      execution: "foreground",
      text: { placeholder: "Reply", submit: "Send" },
    },
  ]);
  client.dispose();
});

test("a policy content field set to undefined keeps the provider's text", async () => {
  const mock = createMockAdapter();

  const client = new Chime({
    adapter: mock.adapter,
    schema: Schema,
    foreground: () => ({
      action: "present",
      content: Object.fromEntries([
        ["title", undefined],
        ["body", "Policy body"],
      ]),
    }),
  });

  await client.start();
  mock.foreground(
    observation({
      presentation: "application-controlled",
      content: { title: "Provider title", body: "Provider body" },
    }),
  );
  await flushMicrotasks();

  expect(mock.submissions).toHaveLength(1);
  expect(mock.submissions[0]?.content).toEqual({
    title: "Provider title",
    body: "Policy body",
  });
  client.dispose();
});

test("unknown actions and invalid reply text never enter a typed consumer", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema: Schema });
  const invalid: ChimeError[] = [];

  client.events.on("invalid", ({ error }) => {
    invalid.push(error);
  });
  await client.start();
  mock.interaction({
    ...observation(),
    kind: "action",
    action: "delete",
    input: undefined,
  });
  mock.interaction({
    ...observation(),
    kind: "action",
    action: "reply",
    input: "  ",
  });

  expect(client.interactions.get()).toEqual([]);
  expect(invalid.map((error) => error.code)).toEqual([
    "INVALID_ACTION",
    "INVALID_PAYLOAD",
  ]);
  client.dispose();
});

test("each foreground decision maps to one resolution of the original", async () => {
  const mock = createMockAdapter();
  let decision: ForegroundDecision = { action: "present" };

  const client = new Chime({
    adapter: mock.adapter,
    schema: Schema,
    foreground: () => decision,
  });

  await client.start();

  const resolutions = [
    { action: "present" },
    { action: "delegate" },
    { action: "suppress" },
  ] satisfies ForegroundDecision[];

  const answers: string[] = [];

  for (const next of resolutions) {
    decision = next;
    answers.push(mock.foreground(observation({ occurrence: null })));
  }

  expect(answers).toEqual([
    "permit-original",
    "delegate-original",
    "suppress-original",
  ]);
  client.dispose();
});

test("a policy that throws suppresses the original and leaves only a code behind", async () => {
  const mock = createMockAdapter();

  const client = new Chime({
    adapter: mock.adapter,
    schema: Schema,
    diagnostics: { history: 5 },
    foreground: () => {
      throw new Error("secret policy detail");
    },
  });

  await client.start();

  expect(mock.foreground(observation({ occurrence: null }))).toBe(
    "suppress-original",
  );
  expect(client.diagnostics.get().history.map((entry) => entry.code)).toEqual([
    "presentation.policy-failed",
  ]);
  expect(JSON.stringify(client.diagnostics.get())).not.toContain("secret");
  client.dispose();
});

test("an asynchronous policy cannot decide, and its late failure is not left unhandled", async () => {
  const mock = createMockAdapter();

  const client = new Chime({
    adapter: mock.adapter,
    schema: Schema,
    // @ts-expect-error Foreground policy is synchronous.
    foreground: async () => {
      await Promise.resolve();

      throw new Error("secret policy detail");
    },
  });

  await client.start();

  expect(mock.foreground(observation({ occurrence: null }))).toBe(
    "suppress-original",
  );
  await flushMicrotasks();
  client.dispose();
});

test("a repeated occurrence gets its first answer without asking the policy again", async () => {
  const mock = createMockAdapter();
  let time = 1_000;
  let decision: ForegroundDecision = { action: "present" };
  const policy = vi.fn(() => decision);

  const client = new Chime({
    adapter: mock.adapter,
    schema: Schema,
    foreground: policy,
    now: () => time,
  });

  await client.start();

  const event = observation({ expires: { at: 5_000 } });

  expect(mock.foreground(event)).toBe("permit-original");

  decision = { action: "suppress" };
  time = 2_000;

  expect(mock.foreground(event)).toBe("permit-original");
  expect(policy).toHaveBeenCalledOnce();
  expect(
    mock.foreground(
      observation({ expires: { at: 5_000 }, presentation: "unknown" }),
    ),
  ).toBe("delegate-original");

  time = 5_000;

  expect(mock.foreground(event)).toBe("suppress-original");
  expect(policy).toHaveBeenCalledOnce();
  client.dispose();
});

test("a repeat that arrives while the policy is still deciding is suppressed", async () => {
  const mock = createMockAdapter();
  const event = observation();
  const nested: string[] = [];

  const client = new Chime({
    adapter: mock.adapter,
    schema: Schema,
    foreground: () => {
      nested.push(mock.foreground(event));

      return { action: "present" };
    },
  });

  await client.start();

  expect(mock.foreground(event)).toBe("permit-original");
  expect(nested).toEqual(["suppress-original"]);
  client.dispose();
});

test("a provider that keeps control of the presentation is never asked about it", async () => {
  const mock = createMockAdapter();

  const policy = vi.fn(
    () => ({ action: "suppress" }) satisfies ForegroundDecision,
  );

  const client = new Chime({
    adapter: mock.adapter,
    schema: Schema,
    foreground: policy,
  });

  await client.start();

  for (const presentation of [
    "provider-managed-uncontrolled",
    "unknown",
  ] satisfies Array<NativeObservation["presentation"]>) {
    expect(mock.foreground(observation({ presentation }))).toBe(
      "delegate-original",
    );
  }

  expect(policy).not.toHaveBeenCalled();
  client.dispose();
});

test("a message without text is never presented, on the foreground path or from a background handler", async () => {
  const mock = createMockAdapter();

  const client = new Chime({
    adapter: mock.adapter,
    schema: Schema,
    diagnostics: { history: 5 },
    foreground: () => ({ action: "present" }),
  });

  const outcomes: string[] = [];

  await client.registerBackgroundHandler(async (_event, context) => {
    const result = await context.present();

    outcomes.push(
      result.status === "failed" ? result.error.code : result.status,
    );
  });

  for (const [index, content] of [
    {},
    { title: "" },
    { subtitle: "Only a subtitle" },
    { title: "", body: "" },
  ].entries()) {
    const event = observation({
      presentation: "application-controlled",
      occurrence: { id: `data-only-${index}`, confidence: "native" },
      content,
    });

    expect(mock.foreground(event)).toBe("permit-original");
    await mock.background(event);
  }

  await flushMicrotasks();

  expect(mock.submissions).toEqual([]);
  expect(outcomes).toEqual(Array(4).fill("INVALID_PAYLOAD"));
  expect(
    client.diagnostics
      .get()
      .history.filter((entry) => entry.code === "presentation.failed"),
  ).toHaveLength(4);
  client.dispose();
});

test("presented text reaches the presenter as a copy of the observation's content", async () => {
  const mock = createMockAdapter();

  const client = new Chime({
    adapter: mock.adapter,
    schema: Schema,
    foreground: () => ({ action: "present" }),
  });

  const content = { body: "Only a body" };

  await client.start();
  mock.foreground(
    observation({ presentation: "application-controlled", content }),
  );
  await flushMicrotasks();

  expect(mock.submissions).toHaveLength(1);
  expect(mock.submissions[0]?.content).toEqual({ body: "Only a body" });
  expect(mock.submissions[0]?.content).not.toBe(content);
  client.dispose();
});

test("a data-only message is presented once with the content the policy brings", async () => {
  const mock = createMockAdapter();
  const content = { title: "New message", body: "From Ada" };

  const client = new Chime({
    adapter: mock.adapter,
    schema: Schema,
    foreground: () => ({ action: "present", content }),
  });

  await client.start();

  const event = observation({
    presentation: "application-controlled",
    content: {},
  });

  expect(mock.foreground(event)).toBe("permit-original");
  expect(mock.foreground(event)).toBe("permit-original");
  await flushMicrotasks();

  expect(mock.submissions).toHaveLength(1);
  expect(mock.submissions[0]?.content).toEqual({
    title: "New message",
    body: "From Ada",
  });
  expect(mock.submissions[0]?.content).not.toBe(content);
  client.dispose();
});

test("content from the policy replaces the message's own text field by field", async () => {
  const mock = createMockAdapter();

  const client = new Chime({
    adapter: mock.adapter,
    schema: Schema,
    foreground: () => ({ action: "present", content: { title: "Mine" } }),
  });

  await client.start();
  mock.foreground(
    observation({
      presentation: "application-controlled",
      content: { title: "Theirs", body: "Kept", subtitle: "Kept too" },
    }),
  );
  await flushMicrotasks();

  expect(mock.submissions.map((request) => request.content)).toEqual([
    { title: "Mine", body: "Kept", subtitle: "Kept too" },
  ]);
  client.dispose();
});

test("a data-only message without text from the message or the policy is refused", async () => {
  const mock = createMockAdapter();

  const decisions: ForegroundDecision[] = [
    { action: "present" },
    { action: "present", content: {} },
    { action: "present", content: { title: "" } },
    { action: "present", content: { subtitle: "Only a subtitle" } },
  ];

  let index = 0;

  const client = new Chime({
    adapter: mock.adapter,
    schema: Schema,
    diagnostics: { history: 5 },
    foreground: () => decisions[index] ?? { action: "suppress" },
  });

  await client.start();

  for (; index < decisions.length; index += 1) {
    expect(
      mock.foreground(
        observation({
          presentation: "application-controlled",
          occurrence: { id: `refused-${index}`, confidence: "native" },
          content: {},
        }),
      ),
    ).toBe("permit-original");
  }

  await flushMicrotasks();

  expect(mock.submissions).toEqual([]);
  expect(
    client.diagnostics
      .get()
      .history.filter((entry) => entry.code === "presentation.failed"),
  ).toHaveLength(decisions.length);
  client.dispose();
});

test("suppress and delegate present nothing for a data-only message, and a message the provider shows ignores the content", async () => {
  const mock = createMockAdapter();
  let decision: ForegroundDecision = { action: "suppress" };

  const client = new Chime({
    adapter: mock.adapter,
    schema: Schema,
    foreground: () => decision,
  });

  await client.start();

  const dataOnly = (id: string) =>
    observation({
      presentation: "application-controlled",
      occurrence: { id, confidence: "native" },
      content: { title: "Has text" },
    });

  expect(mock.foreground(dataOnly("suppressed"))).toBe("suppress-original");

  decision = { action: "delegate" };

  expect(mock.foreground(dataOnly("delegated"))).toBe("delegate-original");

  decision = { action: "present", content: { title: "Mine" } };

  expect(
    mock.foreground(
      observation({
        presentation: "provider-controlled",
        occurrence: { id: "provider-shown", confidence: "native" },
      }),
    ),
  ).toBe("permit-original");
  await flushMicrotasks();

  expect(mock.submissions).toEqual([]);
  client.dispose();
});

test("an invalid payload is announced, and only a presentation Chime controls is suppressed", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema: Schema });
  const invalid: string[] = [];

  client.events.on("invalid", ({ error }) => {
    invalid.push(error.code);
  });
  await client.start();

  const answers = (
    [
      "provider-controlled",
      "application-controlled",
      "provider-managed-uncontrolled",
      "unknown",
    ] satisfies Array<NativeObservation["presentation"]>
  ).map((presentation) =>
    mock.foreground(
      observation({ payload: "{", presentation, occurrence: null }),
    ),
  );

  expect(answers).toEqual([
    "suppress-original",
    "suppress-original",
    "delegate-original",
    "delegate-original",
  ]);
  expect(invalid).toHaveLength(4);
  client.dispose();
});

test("the foreground policy still decides for a live sighting that follows its headless one", async () => {
  const mock = createMockAdapter();
  const policy = vi.fn((): ForegroundDecision => ({ action: "suppress" }));
  const received: string[] = [];

  const client = new Chime({
    adapter: mock.adapter,
    schema: Schema,
    foreground: policy,
  });

  client.events.on("received", ({ execution }) => {
    received.push(execution.runtime);
  });
  await client.registerBackgroundHandler(() => undefined);
  await client.start();
  await mock.background(observation());

  expect(policy).not.toHaveBeenCalled();
  expect(mock.foreground(observation())).toBe("suppress-original");
  expect(policy).toHaveBeenCalledOnce();
  expect(mock.foreground(observation())).toBe("suppress-original");
  expect(policy).toHaveBeenCalledOnce();
  expect(received).toEqual(["headless"]);
  client.dispose();
});

test("a headless sighting after the live one neither asks the policy again nor reports twice", async () => {
  const mock = createMockAdapter();
  const policy = vi.fn((): ForegroundDecision => ({ action: "present" }));
  const received: string[] = [];

  const client = new Chime({
    adapter: mock.adapter,
    schema: Schema,
    foreground: policy,
  });

  client.events.on("received", ({ execution }) => {
    received.push(execution.runtime);
  });
  await client.registerBackgroundHandler(() => undefined);
  await client.start();

  expect(mock.foreground(observation())).toBe("permit-original");

  await mock.background(observation());

  expect(mock.foreground(observation())).toBe("permit-original");
  expect(policy).toHaveBeenCalledOnce();
  expect(received).toEqual(["unknown"]);
  client.dispose();
});

test("a live sighting that follows a headless one presents a data-only message once, with the policy's content", async () => {
  const mock = createMockAdapter();

  const client = new Chime({
    adapter: mock.adapter,
    schema: Schema,
    foreground: () => ({
      action: "present",
      content: { title: "From policy" },
    }),
  });

  await client.registerBackgroundHandler(() => undefined);
  await client.start();
  await mock.background(
    observation({ presentation: "application-controlled" }),
  );
  await flushMicrotasks();

  expect(mock.submissions).toEqual([]);
  expect(
    mock.foreground(observation({ presentation: "application-controlled" })),
  ).toBe("permit-original");
  await flushMicrotasks();
  mock.foreground(observation({ presentation: "application-controlled" }));
  await flushMicrotasks();

  expect(mock.submissions.map(({ content }) => content)).toEqual([
    { title: "From policy", body: undefined },
  ]);
  client.dispose();
});

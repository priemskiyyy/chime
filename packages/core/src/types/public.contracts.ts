import { expectTypeOf } from "vitest";
import { z } from "zod";
import { Chime } from "src/utils/Chime";
import { ChimeError } from "src/utils/ChimeError";
import type { AdapterContext } from "src/types/AdapterContext";
import type { AdapterDescriptor } from "src/types/AdapterDescriptor";
import type { AdapterSink } from "src/types/AdapterSink";
import type { BackgroundContext } from "src/types/BackgroundContext";
import type { ChimeOptions } from "src/types/ChimeOptions";
import type { ConsumerOptions } from "src/types/ConsumerOptions";
import type { ConsumerRegistration } from "src/types/ConsumerRegistration";
import type { ExecutionContext } from "src/types/ExecutionContext";
import type { ForegroundContext } from "src/types/ForegroundContext";
import type { ForegroundDecision } from "src/types/ForegroundDecision";
import type { NotificationContent } from "src/types/NotificationContent";
import { createMockAdapter } from "src/mock/createMockAdapter";
import { encodeEnvelope } from "src/utils/protocol/encodeEnvelope";
import type { DiagnosticCode } from "src/types/DiagnosticCode";
import type { Failure } from "src/types/Failure";
import type { InteractionOf } from "src/types/InteractionOf";
import type { DiagnosticEvent } from "src/types/DiagnosticEvent";
import type { InteractionSummary } from "src/types/InteractionSummary";
import type { NativeObservation } from "src/types/NativeObservation";
import type { NativeResult } from "src/types/NativeResult";
import type { NativeSnapshot } from "src/types/NativeSnapshot";
import type { NotificationRef } from "src/types/NotificationRef";
import type { NotificationAdapter } from "src/types/NotificationAdapter";
import type { PermissionState } from "src/types/PermissionState";
import type { Operation } from "src/types/Operation";
import type { StandardSchema } from "src/types/StandardSchema";
import type { SubmissionResult } from "src/types/SubmissionResult";
import { combine } from "src/utils/combine";
import { createNotificationAdapter } from "src/utils/createNotificationAdapter";
import { notification } from "src/utils/notification";

type PushNative = { sdk: "push" };
type LocalNative = { sdk: "local" };
type PushEvent = { event: "push" };
type LocalEvent = { event: "local" };
type PushToken = { provider: "push"; kind: "push-token"; value: string };

const descriptor = {
  operations: [],
  resources: [],
  actions: { foreground: true, background: false, text: false },
} satisfies Omit<NotificationAdapter["descriptor"], "id">;

const pushAdapter = createNotificationAdapter<PushNative, PushToken, PushEvent>(
  {
    native: { sdk: "push" },
    descriptor: { ...descriptor, id: "push" },
    acquire: () => ({ ports: {}, ready: Promise.resolve(undefined) }),
  },
);

const localAdapter = createNotificationAdapter<LocalNative, never, LocalEvent>({
  native: { sdk: "local" },
  descriptor: { ...descriptor, id: "local" },
  acquire: () => ({ ports: {}, ready: Promise.resolve(undefined) }),
});

export const verifyPublicContracts = () => {
  expectTypeOf<keyof AdapterContext["definitions"]>().toEqualTypeOf<
    "get" | "values"
  >();

  const schema = {
    reminder: z.string().transform((value) => new Date(value)),
    message: notification({
      schema: z.object({ conversation: z.object({ id: z.string() }) }),
      actions: {
        read: { title: "Read", execution: "background" },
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
  const validator: StandardSchema<string, Date> = schema.reminder;

  client
    .schedule({
      id: "later",
      type: "reminder",
      data: "2026-09-29",
      content: { title: "Later" },
      trigger: { at: Date.now() + 1000 },
    })
    .catch(() => undefined);
  client
    .schedule({
      id: "later",
      type: "reminder",
      data: "2026-09-29",
      content: { title: "Later" },
      // @ts-expect-error A trigger is a moment, with no precision to choose.
      trigger: { at: Date.now(), precision: "exact" },
    })
    .catch(() => undefined);
  client
    .schedule({
      id: "later",
      type: "reminder",
      data: "2026-09-29",
      content: { title: "Later" },
      // @ts-expect-error A trigger is epoch milliseconds like expires.at and now(), never a Date.
      trigger: { at: new Date() },
    })
    .catch(() => undefined);
  expectTypeOf(client).not.toHaveProperty("check");
  client
    .display({
      id: "empty",
      type: "reminder",
      data: "2026-09-29",
      // @ts-expect-error Local content requires a title or body.
      content: {},
    })
    .catch(() => undefined);

  const status = client.status.get();

  if (status.state === "failed") {
    expectTypeOf(status.error).toEqualTypeOf<ChimeError>();
  }

  expectTypeOf(validator).toMatchTypeOf<StandardSchema<string, Date>>();
  encodeEnvelope(schema, {
    type: "reminder",
    data: "2026-09-29",
    event: { id: "e1" },
  });
  encodeEnvelope(schema, {
    type: "reminder",
    // @ts-expect-error Transformed outputs are not valid wire inputs.
    data: new Date(),
    event: { id: "e2" },
  });
  // @ts-expect-error Payload type remains tied to its notification name.
  encodeEnvelope(schema, {
    type: "message",
    data: "wrong",
    event: { id: "e3" },
  });
  encodeEnvelope(schema, {
    // @ts-expect-error Notification names are closed by the schema.
    type: "missing",
    data: "wrong",
    event: { id: "e4" },
  });

  client.events.on("received", (event) => {
    if (event.notification.type === "reminder") {
      expectTypeOf(event.notification.data).toEqualTypeOf<Date>();

      return;
    }

    expectTypeOf(
      event.notification.data.conversation.id,
    ).toEqualTypeOf<string>();
  });
  client.interactions.consume(
    (interaction) => {
      if (interaction.type === "message" && interaction.action === "reply") {
        expectTypeOf(interaction.input).toEqualTypeOf<number>();
        expectTypeOf(interaction.execution).toEqualTypeOf<"foreground">();
      }

      expectTypeOf(interaction.execution).toEqualTypeOf<"foreground">();
    },
    { ready: true },
  );
  client.interactions.consume(() => {}, { ready: false, scope: "user-1" });
  client.interactions
    .consume(() => {}, { ready: true, scope: null })
    .update({
      ready: false,
    });
  expectTypeOf<ConsumerRegistration["update"]>()
    .parameter(0)
    .toEqualTypeOf<ConsumerOptions>();
  expectTypeOf<ConsumerRegistration>().not.toHaveProperty("context");
  // @ts-expect-error The queue needs to know whether the application is ready.
  client.interactions.consume(() => {}, {});
  // @ts-expect-error A scope is a key, not an object.
  client.interactions.consume(() => {}, { ready: true, scope: { key: "u" } });
  // @ts-expect-error The options are flat: there is no nested context.
  client.interactions.consume(() => {}, { context: { ready: true } });
  // @ts-expect-error An arrow that returns another API's promise needs a block body.
  client.interactions.consume(() => Promise.resolve(1), { ready: true });
  // @ts-expect-error The queue reads no outcome from a handler.
  client.interactions.consume(() => ({ status: "handled" }), { ready: true });
  client.interactions.discard("id").catch(() => undefined);
  expectTypeOf(client.permissions.openSettings()).resolves.toEqualTypeOf<
    { status: "submitted" } | Failure
  >();

  const permission = client.permissions.get();
  const push = client.push.get();
  const badge = client.badge.get();

  if (permission.status === "error") {
    expectTypeOf(permission.error).toEqualTypeOf<ChimeError>();
    expectTypeOf(permission.error.code).toEqualTypeOf<ChimeError["code"]>();
  }

  if (permission.status === "ready") {
    expectTypeOf(permission.checked).toEqualTypeOf<{ at: number }>();
    expectTypeOf(permission.checked.at).toEqualTypeOf<number>();
    expectTypeOf(permission.error).toEqualTypeOf<null>();
  }

  if (permission.status === "uninitialized") {
    expectTypeOf(permission.checked).toEqualTypeOf<null>();
    expectTypeOf(permission.error).toEqualTypeOf<null>();
  }

  if (permission.status === "unsupported") {
    expectTypeOf(permission.error).toEqualTypeOf<ChimeError | null>();
  }

  if (push.status === "error") {
    expectTypeOf(push.error).toEqualTypeOf<ChimeError>();
    expectTypeOf(push.error.code).toEqualTypeOf<ChimeError["code"]>();
  }

  if (push.status === "ready") {
    expectTypeOf(push.checked).toEqualTypeOf<{ at: number }>();
    expectTypeOf(push.checked.at).toEqualTypeOf<number>();
    expectTypeOf(push.error).toEqualTypeOf<null>();
  }

  if (push.status === "uninitialized") {
    expectTypeOf(push.checked).toEqualTypeOf<null>();
    expectTypeOf(push.error).toEqualTypeOf<null>();
  }

  if (push.status === "unsupported") {
    expectTypeOf(push.error).toEqualTypeOf<ChimeError | null>();
  }

  if (badge.status === "error") {
    expectTypeOf(badge.error).toEqualTypeOf<ChimeError>();
    expectTypeOf(badge.error.code).toEqualTypeOf<ChimeError["code"]>();
    expectTypeOf(badge.value).toEqualTypeOf<number | null>();
  }

  if (badge.status === "ready") {
    expectTypeOf(badge.checked).toEqualTypeOf<{ at: number }>();
    expectTypeOf(badge.checked.at).toEqualTypeOf<number>();
    expectTypeOf(badge.value).toEqualTypeOf<number>();
    expectTypeOf(badge.error).toEqualTypeOf<null>();
  }

  if (badge.status === "uninitialized" || badge.status === "unsupported") {
    expectTypeOf(badge.value).toEqualTypeOf<null>();
    expectTypeOf(badge.checked).toEqualTypeOf<null>();
    expectTypeOf(badge.error).toEqualTypeOf<null>();
  }

  client.events.on("error", (event) => {
    expectTypeOf(event).toEqualTypeOf<{ error: ChimeError }>();
  });
  // @ts-expect-error A discard takes no reason.
  client.interactions.discard("id", { reason: "done" }).catch(() => undefined);
  client
    .registerBackgroundHandler((event) => {
      if (event.kind === "action") {
        expectTypeOf(event.interaction.action).toEqualTypeOf<"read">();
        expectTypeOf(event.interaction.input).toEqualTypeOf<undefined>();
      }
    })
    .catch(() => undefined);

  client.events.on("interaction", ({ interaction }) => {
    if (interaction.type === "message" && interaction.action === "read") {
      expectTypeOf(interaction.execution).toEqualTypeOf<"background">();
    }
  });

  expectTypeOf(client.push.get().endpoints[0]?.kind).toEqualTypeOf<
    "mock-token" | undefined
  >();

  const native = client.native;

  if (native.status === "available") {
    expectTypeOf(native.adapter.calls.acquire).toEqualTypeOf<number>();
  }

  expectTypeOf<SubmissionResult["status"]>().toEqualTypeOf<
    "submitted" | "failed" | "unknown"
  >();
  expectTypeOf(client.operations).toEqualTypeOf<Operation[]>();
  expectTypeOf(client.dispose).toEqualTypeOf<() => void>();
  expectTypeOf(client.status.subscribe).toEqualTypeOf<
    (listener: () => void) => () => void
  >();

  const stop = client.status.subscribe(() => {});

  expectTypeOf(stop).toEqualTypeOf<() => void>();
  client.interactions.consume(
    async () => {
      await Promise.resolve();
    },
    { ready: true },
  );
  client
    // @ts-expect-error A background handler returns nothing or a promise of nothing.
    .registerBackgroundHandler(() => 1)
    .catch(() => undefined);
  client
    .registerBackgroundHandler(async () => {
      await Promise.resolve();
    })
    .catch(() => undefined);
  client.events.on("received", () => 1);
  // @ts-expect-error Only a configuration error takes a message of its own.
  new ChimeError({ code: "DISPOSED", operation: "display", message: "text" });
  new ChimeError({
    code: "INVALID_CONFIGURATION",
    operation: "display",
    message: "text",
  });
  new ChimeError({
    code: "NATIVE_REJECTION",
    operation: "display",
    // @ts-expect-error A ChimeError never takes a cause: the SDK's text stays with onNativeError.
    cause: new Error("secret"),
  });
  expectTypeOf<
    NonNullable<
      ChimeOptions<typeof schema, NotificationAdapter>["onNativeError"]
    >
  >().toEqualTypeOf<(error: unknown, context: { operation: string }) => void>();
  expectTypeOf(client.start).returns.resolves.toEqualTypeOf<
    { status: "active" } | Failure
  >();

  const paired = new Chime({
    adapter: combine({ transport: pushAdapter, presenter: localAdapter }),
    schema,
  });

  const pairedNative = paired.native;

  if (pairedNative.status === "available") {
    expectTypeOf(pairedNative.adapter).toEqualTypeOf<{
      transport: PushNative;
      presenter: LocalNative;
    }>();
  }

  expectTypeOf(paired.native).toEqualTypeOf<
    NativeSnapshot<
      NotificationAdapter<
        { transport: PushNative; presenter: LocalNative },
        PushToken,
        PushEvent | LocalEvent
      >
    >
  >();
  expectTypeOf(paired.push.get().endpoints[0]?.kind).toEqualTypeOf<
    "push-token" | undefined
  >();
  paired.events.on("received", ({ native: event }) => {
    expectTypeOf(event).toEqualTypeOf<PushEvent | LocalEvent>();
  });
  paired.events.on("interaction", ({ native: event }) => {
    expectTypeOf(event).toEqualTypeOf<PushEvent | LocalEvent>();
  });
  expectTypeOf<Chime<typeof schema, typeof mock.adapter>>().toEqualTypeOf(
    client,
  );
  type Schema = typeof schema;
  type Mock = typeof mock.adapter;

  // @ts-expect-error Chime takes a schema and exactly one adapter type.
  expectTypeOf<Chime<Schema>>();
  // @ts-expect-error Chime takes a schema and exactly one adapter type.
  expectTypeOf<Chime<Schema, Mock, Mock>>();
  // @ts-expect-error The adapter type must be a NotificationAdapter.
  expectTypeOf<Chime<Schema, string>>();

  client
    .display({
      id: "message",
      type: "message",
      data: { conversation: { id: "1" } },
      // @ts-expect-error A notification shows every action its type declares, so a request selects none.
      actions: ["read"],
      content: { title: "Hello" },
    })
    .catch(() => undefined);
  // @ts-expect-error The separate transport and presenter options are gone.
  new Chime({ transport: pushAdapter, presenter: localAdapter, schema });
  // @ts-expect-error One adapter is required.
  new Chime({ schema });
  // @ts-expect-error Combination needs both a transport and a presenter.
  combine({ transport: pushAdapter });
  // @ts-expect-error Combination takes adapters, not SDK handles.
  combine({ transport: pushAdapter, presenter: { sdk: "local" } });
  new Chime({
    adapter: mock.adapter,
    schema,
    // @ts-expect-error Foreground policy is synchronous.
    foreground: async () => ({ action: "present" }),
  });

  const content: NotificationContent = { title: "Hello" };
  const decide = (decision: ForegroundDecision) => decision;

  decide({ action: "present" });
  decide({ action: "present", content });
  // @ts-expect-error Only a decision to present brings content.
  decide({ action: "suppress", content });
  // @ts-expect-error Only a decision to present brings content.
  decide({ action: "delegate", content });

  // @ts-expect-error Only a decision to present brings content, annotated or not.
  const suppressed: ForegroundDecision = { action: "suppress", content };

  new Chime({
    adapter: mock.adapter,
    schema,
    // @ts-expect-error Only a decision to present brings content, returned or not.
    foreground: () => ({ action: "suppress", content }),
  });
  new Chime({
    adapter: mock.adapter,
    schema,
    // @ts-expect-error Only a decision to present brings content, returned or not.
    foreground: () => ({ action: "delegate", content }),
  });
  expectTypeOf(suppressed).toEqualTypeOf<ForegroundDecision>();
  new Chime({
    adapter: mock.adapter,
    schema,
    foreground: () => ({ action: "present", content }),
  });
  new Chime({
    adapter: mock.adapter,
    schema,
    foreground: (_notification, context) => {
      expectTypeOf(context).toEqualTypeOf<ForegroundContext>();
      expectTypeOf(context.execution).toEqualTypeOf<ExecutionContext>();
      expectTypeOf(context.presentation).toEqualTypeOf<
        NativeObservation["presentation"]
      >();

      return { action: "delegate" };
    },
  });
  expectTypeOf<BackgroundContext["present"]>().toEqualTypeOf<
    (content?: NotificationContent) => Promise<SubmissionResult>
  >();

  expectTypeOf<NativeResult<string>["status"]>().toEqualTypeOf<
    "accepted" | "rejected"
  >();
  expectTypeOf<InteractionSummary["reason"]>().toEqualTypeOf<
    "HANDLER_FAILED" | "OUTCOME_UNKNOWN" | null
  >();
  expectTypeOf<InteractionSummary>().not.toHaveProperty("error");
  expectTypeOf<NativeObservation["payload"]>().toEqualTypeOf<
    string | undefined
  >();
  expectTypeOf<DiagnosticEvent["code"]>().toEqualTypeOf<DiagnosticCode>();
  expectTypeOf<
    "operation.reconciled.submitted" | "operation.reconciled.failed"
  >().toExtend<DiagnosticCode>();
  expectTypeOf<
    "operation.reconciled.accepted" | "operation.reconciled.rejected"
  >().not.toExtend<DiagnosticCode>();
  expectTypeOf<AdapterContext>().not.toHaveProperty("execution");
  expectTypeOf<AdapterContext>().not.toHaveProperty("authority");
  expectTypeOf<AdapterSink>().not.toHaveProperty("notification");
  expectTypeOf<AdapterDescriptor>().not.toHaveProperty("platform");
  expectTypeOf<NativeObservation>().not.toHaveProperty("execution");
  expectTypeOf<NotificationRef>().not.toHaveProperty("origin");
  expectTypeOf<PermissionState["canAsk"]>().toEqualTypeOf<
    "yes" | "no" | "unknown"
  >();
  expectTypeOf<PermissionState>().not.toHaveProperty("ask");
  // @ts-expect-error HANDLER_FAILED is a queue state, not an error code.
  new ChimeError({ code: "HANDLER_FAILED", operation: "display" });

  return client;
};

export type ContractInteraction = InteractionOf<{
  reminder: ReturnType<typeof z.string>;
}>;

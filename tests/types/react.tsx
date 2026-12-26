import { Chime, ChimeError } from "@priemskiyyy/chime";
import type {
  ForegroundInteractionOf,
  NotificationAdapter,
} from "@priemskiyyy/chime";
import { createMockAdapter } from "@priemskiyyy/chime/mock";
import { oneSignal } from "@priemskiyyy/chime-onesignal";
import {
  ChimeProvider,
  useChime,
  useChimeStatus,
  useNotificationBadge,
  useNotificationConsumer,
  useNotificationEvent,
  useNotificationInteractions,
  useNotificationPermission,
  usePushRegistration,
} from "@priemskiyyy/chime-react";
import type {
  ChimeProviderProps,
  RegisteredChime,
  RegisteredEvents,
  RegisteredInteraction,
} from "@priemskiyyy/chime-react";
import type { OneSignal } from "react-native-onesignal";
import { expectTypeOf } from "vitest";
import { z } from "zod";

import { schema } from "tests/types/schema";

declare const sdk: typeof OneSignal;

export const chime = new Chime({
  schema,
  adapter: oneSignal({ sdk, platform: "ios" }),
});

// Declaration merging needs an interface: this is how a consumer's hooks learn its Chime.
declare module "@priemskiyyy/chime-react" {
  interface Register {
    chime: typeof chime;
  }
}

expectTypeOf<RegisteredChime>().toEqualTypeOf<typeof chime>();

// The registered event map and interaction are importable, to type a handler written by hand.
expectTypeOf<RegisteredEvents["error"]>().toEqualTypeOf<{
  error: ChimeError;
}>();
expectTypeOf<
  RegisteredEvents["registrationChanged"]["endpoints"][number]["provider"]
>().toEqualTypeOf<"onesignal">();
expectTypeOf<RegisteredInteraction>().toEqualTypeOf<
  ForegroundInteractionOf<typeof schema>
>();

export const handleInteraction = (interaction: RegisteredInteraction) => {
  if (interaction.type === "reminder") {
    expectTypeOf(interaction.data).toEqualTypeOf<string>();
  }
};

// Registered, the provider takes a Chime over the registered schema and any adapter.
expectTypeOf<ChimeProviderProps["chime"]>().toEqualTypeOf<
  Chime<typeof schema, NotificationAdapter>
>();

export const mocked = new Chime({
  schema,
  adapter: createMockAdapter().adapter,
});

expectTypeOf(chime).toExtend<ChimeProviderProps["chime"]>();
expectTypeOf(mocked).toExtend<ChimeProviderProps["chime"]>();

export const other = new Chime({
  schema: { other: z.string() },
  adapter: createMockAdapter().adapter,
});

export const subset = new Chime({
  schema: { reminder: schema.reminder },
  adapter: createMockAdapter().adapter,
});

export const superset = new Chime({
  schema: { ...schema, extra: z.string() },
  adapter: createMockAdapter().adapter,
});

// @ts-expect-error -- a Chime over another schema is not the registered one, whatever its adapter.
export const otherSchema: ChimeProviderProps["chime"] = other;

// @ts-expect-error -- a Chime that declares fewer notifications is not the registered one.
export const fewer: ChimeProviderProps["chime"] = subset;

// @ts-expect-error -- a Chime that declares more notifications is not the registered one.
export const more: ChimeProviderProps["chime"] = superset;

export const Status = () => {
  const registered = useChime();
  const status = useChimeStatus();
  const push = usePushRegistration();
  const permission = useNotificationPermission();
  const interactions = useNotificationInteractions();
  const badge = useNotificationBadge();

  useNotificationEvent("received", ({ notification }) => {
    expectTypeOf(notification.type).toEqualTypeOf<"message" | "reminder">();
  });

  useNotificationEvent("registrationChanged", ({ endpoints }) => {
    expectTypeOf(endpoints[0]?.provider).toEqualTypeOf<
      "onesignal" | undefined
    >();
  });

  expectTypeOf(registered).toEqualTypeOf<typeof chime>();
  expectTypeOf(status.state).toEqualTypeOf<
    "idle" | "starting" | "active" | "disposed" | "failed"
  >();
  expectTypeOf(push.endpoints[0]?.provider).toEqualTypeOf<
    "onesignal" | undefined
  >();

  if (permission.status === "error") {
    expectTypeOf(permission.error.code).toEqualTypeOf<ChimeError["code"]>();
  }

  if (push.status === "ready") {
    expectTypeOf(push.checked.at).toEqualTypeOf<number>();
  }

  if (badge.status === "ready") {
    expectTypeOf(badge.value).toEqualTypeOf<number>();
    expectTypeOf(badge.checked.at).toEqualTypeOf<number>();
    expectTypeOf(badge.error).toEqualTypeOf<null>();
  }

  if (badge.status === "error") {
    expectTypeOf(badge.value).toEqualTypeOf<number | null>();
    expectTypeOf(badge.error).toEqualTypeOf<ChimeError>();
  }

  if (badge.status === "uninitialized") {
    expectTypeOf(badge.value).toEqualTypeOf<null>();
  }

  return <span>{status.state + interactions.length}</span>;
};

export const Inbox = () => {
  useNotificationConsumer(
    (interaction, { signal }) => {
      expectTypeOf(signal).toEqualTypeOf<AbortSignal>();

      if (interaction.type === "reminder") {
        expectTypeOf(interaction.data).toEqualTypeOf<string>();

        return;
      }

      if (interaction.action === "reply") {
        expectTypeOf(interaction.input).toEqualTypeOf<string>();
        expectTypeOf(interaction.data.conversation.id).toEqualTypeOf<string>();

        return;
      }

      expectTypeOf(interaction.input).toEqualTypeOf<undefined>();
    },
    { ready: true, scope: "user-1" },
  );

  return null;
};

export const Root = () => (
  <ChimeProvider chime={chime}>
    <Status />
  </ChimeProvider>
);

export const TestRoot = () => (
  <ChimeProvider chime={mocked}>
    <Status />
    <Inbox />
  </ChimeProvider>
);

export const WrongRoot = () => (
  // @ts-expect-error -- the provider refuses a Chime over another schema.
  <ChimeProvider chime={other}>
    <Status />
  </ChimeProvider>
);

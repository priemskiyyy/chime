import { Chime } from "@priemskiyyy/chime";
import type {
  BadgeSnapshot,
  ChimeError,
  ChimeEvents,
  ForegroundInteractionOf,
  HandlingContext,
  InteractionSummary,
  NotificationAdapter,
  NotificationSchema,
  PermissionSnapshot,
  PushEndpoint,
  PushSnapshot,
  RuntimeStatus,
} from "@priemskiyyy/chime";
import { createMockAdapter } from "@priemskiyyy/chime/mock";
import { expectTypeOf } from "vitest";
import { z } from "zod";

import { useChime } from "src/hooks/useChime";
import { useChimeStatus } from "src/hooks/useChimeStatus";
import { useNotificationBadge } from "src/hooks/useNotificationBadge";
import { useNotificationConsumer } from "src/hooks/useNotificationConsumer";
import { useNotificationEvent } from "src/hooks/useNotificationEvent";
import { useNotificationInteractions } from "src/hooks/useNotificationInteractions";
import { useNotificationPermission } from "src/hooks/useNotificationPermission";
import { usePushRegistration } from "src/hooks/usePushRegistration";
import type { ChimeProviderProps } from "src/types/ChimeProviderProps";
import type {
  RegisteredChime,
  RegisteredEndpoint,
  RegisteredNativeEvent,
  RegisteredSchema,
} from "src/types/Register";
import type { RegisteredInteraction } from "src/types/RegisteredInteraction";
import type { RegisterMissing } from "src/types/RegisterMissing";

const typed = new Chime({
  adapter: createMockAdapter().adapter,
  schema: { message: z.string() },
});

// @ts-expect-error -- unregistered, the provider takes the untyped Chime or the registration message, which a typed Chime is neither of, so registration cannot be forgotten.
export const unregistered: ChimeProviderProps["chime"] = typed;

expectTypeOf<RegisterMissing>().toEqualTypeOf<'Register your Chime first: declare module "@priemskiyyy/chime-react" { interface Register { chime: typeof chime } }'>();

expectTypeOf<ChimeProviderProps["chime"]>().toEqualTypeOf<
  Chime<NotificationSchema, NotificationAdapter> | RegisterMissing
>();

expectTypeOf<RegisteredChime>().toEqualTypeOf<
  Chime<NotificationSchema, NotificationAdapter>
>();

expectTypeOf<RegisteredInteraction>().toEqualTypeOf<
  ForegroundInteractionOf<NotificationSchema> | RegisterMissing
>();

export const useTypeContracts = () => {
  expectTypeOf(useChime().status.get()).toEqualTypeOf<RuntimeStatus>();
  expectTypeOf<RegisteredSchema>().toEqualTypeOf<NotificationSchema>();
  expectTypeOf<RegisteredEndpoint>().toEqualTypeOf<PushEndpoint>();
  expectTypeOf<RegisteredNativeEvent>().toEqualTypeOf<object>();

  expectTypeOf(useChimeStatus()).toEqualTypeOf<RuntimeStatus>();
  expectTypeOf(useNotificationPermission()).toEqualTypeOf<PermissionSnapshot>();
  expectTypeOf(usePushRegistration()).toEqualTypeOf<
    PushSnapshot<PushEndpoint>
  >();
  expectTypeOf(useNotificationInteractions()).toEqualTypeOf<
    InteractionSummary[]
  >();
  expectTypeOf(useNotificationBadge()).toEqualTypeOf<BadgeSnapshot>();
  expectTypeOf(useNotificationEvent("error", () => {})).toEqualTypeOf<void>();

  useNotificationEvent("registrationChanged", (snapshot) => {
    expectTypeOf(snapshot).toEqualTypeOf<
      ChimeEvents<
        NotificationSchema,
        PushEndpoint,
        object
      >["registrationChanged"]
    >();
  });

  useNotificationEvent("error", (event) => {
    expectTypeOf(event).toEqualTypeOf<{ error: ChimeError }>();
  });

  // @ts-expect-error -- permission is read from its snapshot, which has no event.
  useNotificationEvent("permissionChanged", () => {});

  expectTypeOf(useNotificationConsumer(() => {})).toEqualTypeOf<void>();

  useNotificationConsumer(
    (interaction, context) => {
      expectTypeOf(interaction).toEqualTypeOf<
        ForegroundInteractionOf<NotificationSchema> | RegisterMissing
      >();
      expectTypeOf(context).toEqualTypeOf<HandlingContext>();
    },
    { ready: true, scope: "user-1" },
  );
  useNotificationConsumer(async () => {}, { scope: null });
  // @ts-expect-error -- an arrow that returns another API's promise needs a block body.
  useNotificationConsumer(() => Promise.resolve(1));

  useNotificationConsumer((interaction) => {
    expectTypeOf<
      Exclude<typeof interaction, ForegroundInteractionOf<NotificationSchema>>
    >().toEqualTypeOf<RegisterMissing>();

    // @ts-expect-error -- unregistered, a field of the interaction is read from the registration message, which names the fix.
    expectTypeOf(interaction.kind).toBeString();
  });

  // @ts-expect-error -- ready is a flag.
  useNotificationConsumer(() => {}, { ready: "yes" });

  // @ts-expect-error -- scope is a key, not an object.
  useNotificationConsumer(() => {}, { scope: { key: "user-1" } });

  // @ts-expect-error -- a handler returns nothing, or a promise of nothing.
  useNotificationConsumer(() => 1);

  // @ts-expect-error -- the queue reads no outcome from a handler.
  useNotificationConsumer(() => ({ status: "handled" }));

  // @ts-expect-error -- every hook reads the provider's Chime, never a client argument.
  useNotificationConsumer(typed, () => {});

  // @ts-expect-error -- Chime has no event of that name.
  useNotificationEvent("tokenRefreshed", () => {});

  // @ts-expect-error -- a handler reads its own event's payload.
  useNotificationEvent("invalid", (event: { reason: string }) => event.reason);

  // @ts-expect-error -- every hook reads the provider's Chime, never a client argument.
  useNotificationBadge(typed);

  // @ts-expect-error -- the provider publishes a Chime.
  const withoutChime: ChimeProviderProps = { children: null };

  return withoutChime;
};

import type { HandlingContext } from "@priemskiyyy/chime";
import {
  useEffect,
  useEffectEvent,
  useInsertionEffect,
  useLayoutEffect,
  useState,
} from "react";
import { createConsumerSlot } from "src/hooks/internal/createConsumerSlot";
import { useChime } from "src/hooks/useChime";
import type { RegisteredInteraction } from "src/types/RegisteredInteraction";

/**
 * Consumes the foreground presses and actions while the component is
 * mounted: it registers `chime.interactions.consume` from a microtask that
 * unmounting cancels, and disposes the registration when it leaves. Strict
 * Mode's simulated unmount registers nothing and abandons no press, neither
 * one that waited nor one that is being handled. The handler is read from the
 * latest commit, so an inline handler needs no `useCallback` and a new one
 * never interrupts a running attempt. The interaction is typed by the
 * registered Chime: it narrows on `type`, then `action`, then `input`. Until a
 * Chime is registered, the interaction also carries the line that says how to
 * register it, so reading a field fails with that line and not with `never`. A
 * Chime has one consumer, so a second one throws the core's
 * `INTERACTION_CONSUMER_CONFLICT` from the component, one microtask after it
 * mounts, where an error boundary catches it. The handler returns
 * `void | Promise<void>`, so an arrow that returns another API's promise
 * needs a block body.
 *
 * `ready` holds the queue back while the application cannot act on an
 * interaction yet, such as before navigation is mounted (default `true`).
 * `scope` is a key, such as the signed-in user's id, that fences the queue
 * (default `null`). A change to either registers again: turning `ready` off
 * abandons a running attempt as uncertain, turning it on interrupts nothing,
 * and leaving a `scope` drops every press that arrived under it, so keep the
 * key and turn `ready` off while the session only loads. Unmounting names
 * nobody, and the scope stays until another one is named.
 *
 * @example
 * ```tsx
 * useNotificationConsumer(
 *   (interaction, { signal }) => {
 *     if (interaction.type === "message" && interaction.action === "reply") {
 *       return sendReply(interaction.data.conversation.id, interaction.input, signal);
 *     }
 *   },
 *   { ready: navigationReady, scope: userId },
 * );
 * ```
 */
export const useNotificationConsumer = (
  handler: (
    interaction: RegisteredInteraction,
    context: HandlingContext,
  ) => void | Promise<void>,
  options: { ready?: boolean; scope?: string | null } = {},
): void => {
  const chime = useChime();
  const { ready = true, scope = null } = options;
  const handle = useEffectEvent(handler);
  const [failure, setFailure] = useState<{ error: unknown } | null>(null);

  if (failure !== null) {
    throw failure.error;
  }

  const [slot] = useState(createConsumerSlot);

  const register = useEffectEvent(() => {
    slot.open(
      { chime, ready, scope },
      (current) =>
        chime.interactions.consume(
          (interaction, context) => handle(interaction, context),
          current,
        ),
      (error) => setFailure({ error }),
    );
  });

  // The consumer lives as long as the passive effects do: a hidden Activity gives it back, and a Suspense boundary that shows its fallback does not.
  useEffect(() => {
    slot.mount();
    register();

    return slot.hide;
  }, [slot, chime]);

  // Passive effects run some time after the commit, and a press in between would reach the new handler under the old readiness and scope. There is no cleanup, because Suspense runs that when it hides the component.
  useLayoutEffect(() => {
    if (slot.isOpen()) {
      register();
    }
  }, [slot, chime, ready, scope]);

  // React runs this cleanup only when the component really leaves, and before the next event.
  useInsertionEffect(() => {
    slot.mount();

    return slot.unmount;
  }, [slot]);
};

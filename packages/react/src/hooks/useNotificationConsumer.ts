import type { ConsumerRegistration, HandlingContext } from "@priemskiyyy/chime";
import { useEffectEvent, useLayoutEffect, useState } from "react";
import { useChime } from "src/hooks/useChime";
import type { RegisteredInteraction } from "src/types/RegisteredInteraction";

/**
 * Consumes the foreground presses and actions while the component is
 * mounted: it registers `chime.interactions.consume` from a microtask that
 * unmounting cancels and disposes the registration on cleanup, so Strict
 * Mode's simulated unmount never registers, and never abandons a press that
 * was queued before the component mounted. The handler is read from the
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
 * (default `null`). A change to either registers again: turning `ready` off or
 * changing `scope` abandons a running attempt as uncertain, and turning
 * `ready` on interrupts nothing.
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

  // A passive effect runs some time after the commit, and a press in between would reach the new handler under the old readiness and scope.
  useLayoutEffect(() => {
    let cancelled = false;

    let registration: ConsumerRegistration | null = null;

    queueMicrotask(() => {
      if (cancelled) {
        return;
      }

      try {
        registration = chime.interactions.consume(
          (interaction, context) => handle(interaction, context),
          { ready, scope },
        );
      } catch (error) {
        setFailure({ error });
      }
    });

    return () => {
      cancelled = true;
      registration?.dispose();
    };
  }, [chime, ready, scope]);
};

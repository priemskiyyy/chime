import { useEffect, useEffectEvent } from "react";

import { useChime } from "src/hooks/useChime";
import type { RegisteredEvents } from "src/types/RegisteredEvents";

/**
 * Subscribes once per Chime and event name, and calls the latest committed
 * handler, so an inline handler never resubscribes. The payload is typed by
 * the registered Chime. Unmounting removes the subscription.
 *
 * @example
 * ```tsx
 * useNotificationEvent("registrationChanged", ({ endpoints }) => {
 *   syncTokens(endpoints.map(({ value }) => value));
 * });
 * ```
 */
export const useNotificationEvent = <TName extends keyof RegisteredEvents>(
  name: TName,
  handler: (event: RegisteredEvents[TName]) => unknown,
): void => {
  const chime = useChime();
  const onEvent = useEffectEvent(handler);

  useEffect(
    () => chime.events.on(name, (event) => onEvent(event)),
    [chime, name],
  );
};

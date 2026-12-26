import type { ChimeEvents } from "@priemskiyyy/chime";

import type {
  RegisteredEndpoint,
  RegisteredNativeEvent,
  RegisteredSchema,
} from "src/types/Register";

/**
 * The registered Chime's events by name, as `useNotificationEvent` delivers
 * them: the payload of each is typed by the registered schema, adapter and
 * SDK. Use it to type a handler written outside the hook.
 *
 * @example
 * ```ts
 * const handleReceived = ({ notification }: RegisteredEvents["received"]) => {
 *   console.log(notification.type);
 * };
 * ```
 */
export type RegisteredEvents = ChimeEvents<
  RegisteredSchema,
  RegisteredEndpoint,
  RegisteredNativeEvent
>;

import type { Notification, NotificationTaskPayload } from "expo-notifications";

/**
 * The native value behind an observation: a delivered notification, or the
 * payload `expo-task-manager` hands a background task.
 *
 * @example
 * ```ts
 * chime.events.on("received", ({ native }) => {
 *   const event: ExpoEvent = native;
 * });
 * ```
 */
export type ExpoEvent = Notification | NotificationTaskPayload;

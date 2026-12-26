import type {
  NativeAction,
  NotificationContent,
  NotificationRef,
} from "@priemskiyyy/chime";

/** A notification the simulated OS is showing as a banner, with the buttons its type declares. */
export type PresentedNotification = {
  id: number;
  origin: "local" | "remote";
  ref: NotificationRef | null;
  payload: string | undefined;
  content: NotificationContent;
  actions: NativeAction[];
};

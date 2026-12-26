import type { NotificationAdapter } from "src/types/NotificationAdapter";

/**
 * The application's own SDK handles, available only after acquisition, with
 * their concrete types kept.
 *
 * @example
 * ```ts
 * if (chime.native.status === "available") {
 *   console.log(chime.native.adapter);
 * }
 * ```
 */
export type NativeSnapshot<TAdapter extends NotificationAdapter> =
  | { status: "unavailable" }
  | { status: "available"; adapter: TAdapter["native"] };

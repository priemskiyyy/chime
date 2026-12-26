import type { NotificationAdapter } from "src/types/NotificationAdapter";

/**
 * A push transport and a local presenter that Chime treats as one adapter.
 *
 * @example
 * ```ts
 * const options = { transport: firebase(sdk), presenter: notifee(sdk) };
 * ```
 */
export type CombineOptions<
  TTransport extends NotificationAdapter,
  TPresenter extends NotificationAdapter,
> = {
  transport: TTransport;
  presenter: TPresenter;
};

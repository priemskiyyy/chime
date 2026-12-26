import type { NotificationAdapter } from "src/types/NotificationAdapter";

/**
 * A fake SDK driver retained independently of removable listeners. The
 * adapter may be one factory result or a `combine` result; `emit` makes the
 * fake SDKs deliver a native callback and `listeners` counts every live
 * subscription.
 *
 * @example
 * ```ts
 * const fixture = { adapter, emit, listeners: () => subscriptions.size };
 * ```
 */
export type AdapterFixture = {
  adapter: NotificationAdapter;
  emit: () => void;
  listeners: () => number;
};

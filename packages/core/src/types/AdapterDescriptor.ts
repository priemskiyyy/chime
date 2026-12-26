import type { Operation } from "src/types/Operation";

/**
 * What an adapter is, known before any SDK call: its id, the operations it
 * implements, the SDK objects it claims and the action kinds it can carry.
 *
 * @example
 * ```ts
 * const descriptor: AdapterDescriptor = { id: "expo", operations: ["display"], resources: [], actions: { foreground: true, background: false, text: false } };
 * ```
 */
export type AdapterDescriptor = {
  /**
   * The adapter's name. It is the `owner` of every reference the Chime mints,
   * so changing it orphans references already scheduled or showing.
   */
  id: string;
  /**
   * The operations implemented on this platform. Each one needs its port, and
   * every port needs its operation.
   */
  operations: Operation[];
  /**
   * Claims on borrowed SDK objects, each a stable object as `key` and a
   * `name`. A second Chime that claims the same pair fails with
   * `OWNERSHIP_CONFLICT` until the first is disposed.
   */
  resources: Array<{ key: object; name: string }>;
  /**
   * Which action kinds the adapter can carry. A schema action outside it makes
   * `new Chime` throw `INVALID_CONFIGURATION`.
   */
  actions: { foreground: boolean; background: boolean; text: boolean };
};

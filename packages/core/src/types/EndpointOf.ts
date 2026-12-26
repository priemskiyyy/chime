import type { AdapterConnection } from "src/types/AdapterConnection";

/**
 * Preserves each selected adapter's endpoint family.
 *
 * @example
 * ```ts
 * type Endpoint = EndpointOf<typeof adapter>;
 * ```
 */
export type EndpointOf<TAdapter> = TAdapter extends {
  acquire: (...args: never[]) => AdapterConnection<infer TEndpoint>;
}
  ? TEndpoint
  : never;

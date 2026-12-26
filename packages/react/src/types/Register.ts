import type {
  Chime,
  EndpointOf,
  NativeEventOf,
  NotificationAdapter,
  NotificationSchema,
} from "@priemskiyyy/chime";

/**
 * Declaration-merging target that types every hook of this package with the
 * application's Chime. Augment it once, next to the Chime:
 *
 * @example
 * ```ts
 * declare module "@priemskiyyy/chime-react" {
 *   interface Register {
 *     chime: typeof chime;
 *   }
 * }
 * ```
 */
export interface Register {}

type Registration = Register extends {
  chime: Chime<infer TSchema, infer TAdapter>;
}
  ? { schema: TSchema; adapter: TAdapter }
  : { schema: NotificationSchema; adapter: NotificationAdapter };

/**
 * The registered Chime, or an untyped `Chime` when nothing is registered. The
 * provider publishes it to `useChime`, but accepts any Chime over the
 * registered schema: a Chime over the mock is typed as the registered one, so
 * its `native` handles and endpoints are the registered adapter's types, not
 * the mock's.
 *
 * @example
 * ```ts
 * const handleSettingsPress = (chime: RegisteredChime) =>
 *   chime.permissions.refresh();
 * ```
 */
export type RegisteredChime = Chime<
  Registration["schema"],
  Registration["adapter"]
>;

/**
 * The registered Chime's schema, or any schema when nothing is registered.
 *
 * @example
 * ```ts
 * type NotificationName = keyof RegisteredSchema;
 * ```
 */
export type RegisteredSchema = Registration["schema"];

/**
 * The push endpoint family of the registered Chime's adapter.
 *
 * @example
 * ```ts
 * const endpoints: RegisteredEndpoint[] = usePushRegistration().endpoints;
 * ```
 */
export type RegisteredEndpoint = EndpointOf<Registration["adapter"]>;

/**
 * The live SDK event type of the registered Chime's adapter.
 *
 * @example
 * ```ts
 * type Native = RegisteredNativeEvent;
 * ```
 */
export type RegisteredNativeEvent = NativeEventOf<Registration["adapter"]>;

import { createMock } from "src/mock/createMock";
import type { MockAdapter } from "src/types/MockAdapter";
import type { NotificationSchema } from "src/types/NotificationSchema";

/**
 * A scriptable fake SDK with its raw sinks retained, so a test can deliver
 * late or adversarial native callbacks. It is a test double, not evidence of
 * device behavior.
 *
 * Pass the `schema` and the mock also simulates the provider and the person
 * without a hand-built `NativeObservation`: `receive` a push, `press` a
 * notification, `act` on one of its buttons, and `fire` a scheduled
 * notification when its time comes. Each one is encoded with the real wire
 * protocol, so the runtime decodes it as it would in production, and misuse
 * (a wrong type, wrong data, a missing or unwanted `input`) fails to compile.
 * `receive` and `fire` deliver as the foreground and return the
 * `ForegroundResolution` the `foreground` policy decided. Without a schema
 * there is nothing to type a notification by, so `press` and `act` are
 * absent.
 *
 * `permission` is the person's choice: it starts `authorized`, `set` changes
 * what the next read sees as if the person used Settings, and `answer` is
 * what they say at the next prompt, which a request applies only while the
 * permission is `not-determined`. `calls.permission` counts requests, never
 * reads.
 *
 * @example
 * ```ts
 * const mock = createMockAdapter({ schema });
 * const chime = new Chime({ adapter: mock.adapter, schema });
 *
 * mock.permission.set("not-determined");
 * mock.permission.answer("denied");
 *
 * await chime.start();
 *
 * const resolution = mock.receive({ type: "reminder", data: "break" });
 * mock.act({
 *   type: "message",
 *   data: { conversation: { id: "c1" } },
 *   action: "reply",
 *   input: "On my way",
 * });
 * ```
 */
export function createMockAdapter(): MockAdapter;

/**
 * The mock with a schema: `receive`, `press`, `act` and `fire` simulate the
 * provider and the person, typed by the schema.
 *
 * @example
 * ```ts
 * const mock = createMockAdapter({ schema });
 *
 * mock.press({ type: "reminder", data: "break" });
 * ```
 */
export function createMockAdapter<TSchema extends NotificationSchema>(options: {
  schema: TSchema;
}): MockAdapter<TSchema>;

// Restores the schema-dependent shape: `press` and `act` are typed only when a schema is passed, and the implementation always carries them.
export function createMockAdapter(
  options: { schema?: NotificationSchema } = {},
) {
  return createMock(options);
}

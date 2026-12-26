import type { InputOf } from "src/types/InputOf";
import type { NativeObservation } from "src/types/NativeObservation";
import type { NotificationContent } from "src/types/NotificationContent";
import type { NotificationSchema } from "src/types/NotificationSchema";
import type { Flat } from "src/types/internal/Flat";

/**
 * A notification the mock raises, typed by the schema: `data` is the wire
 * input of the notification `type` names. `receive` delivers it as a push that
 * arrives in the foreground and returns the policy's resolution, and `press`
 * taps it. The mock encodes it with the real protocol, so the runtime decodes
 * it as it would a production one.
 *
 * @example
 * ```ts
 * const mock = createMockAdapter({ schema });
 *
 * const resolution = mock.receive({ type: "reminder", data: "break" });
 * mock.press({ type: "reminder", data: "break" });
 * ```
 */
export type MockDelivery<TSchema extends NotificationSchema> = Flat<
  {
    [TName in Extract<keyof TSchema, string>]: {
      type: TName;
      data: InputOf<TSchema[TName]>;
      content?: NotificationContent;
      presentation?: NativeObservation["presentation"];
    };
  }[Extract<keyof TSchema, string>]
>;

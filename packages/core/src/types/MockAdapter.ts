import type { createMock } from "src/mock/createMock";
import type { NotificationSchema } from "src/types/NotificationSchema";

/**
 * The mock `createMockAdapter` returns, for annotating a variable or a
 * parameter. Pass the schema's type to get the simulation helpers `press` and
 * `act` typed by it; without one they are absent, and the raw callbacks stay
 * available.
 *
 * @example
 * ```ts
 * let mock: MockAdapter<typeof schema>;
 *
 * mock = createMockAdapter({ schema });
 * ```
 */
export type MockAdapter<
  TSchema extends NotificationSchema = Record<never, never>,
> = [keyof TSchema] extends [never]
  ? Omit<ReturnType<typeof createMock<TSchema>>, "press" | "act">
  : ReturnType<typeof createMock<TSchema>>;

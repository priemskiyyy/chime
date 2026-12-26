import type { StandardSchema } from "src/types/StandardSchema";

/**
 * An explicit button or a validated text action.
 *
 * @example
 * ```ts
 * const action: NotificationAction = { title: "Read", execution: "foreground" };
 * ```
 */
export type NotificationAction = {
  title: string;
  execution: "foreground" | "background";
} & (
  | { input?: never; text?: never }
  | {
      input: StandardSchema<string>;
      text: { placeholder: string; submit: string };
    }
);

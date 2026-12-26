import type { NativeObservation } from "src/types/NativeObservation";

/**
 * Native actions remain untrusted names until the core checks the schema.
 *
 * @example
 * ```ts
 * const action = { kind: "action", action: "reply", input: "Hello" };
 * ```
 */
export type NativeInteraction<TNative = object> = NativeObservation<TNative> &
  (
    | { kind: "press" | "dismiss"; action: null; input: undefined }
    | { kind: "action"; action: string; input: string | undefined }
  );

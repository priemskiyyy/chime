import type { NativeDefinition } from "src/types/NativeDefinition";

/**
 * Prepared action metadata shared by readers; registration is fixed at
 * construction.
 */
export type NativeDefinitions = Pick<
  Map<string, NativeDefinition>,
  "get" | "values"
>;

import type { NativeAction } from "src/types/NativeAction";

/**
 * Native registration metadata, without application schemas or handlers. A
 * type that declares actions carries the iOS category `${namespace}.${type}`
 * that the adapter registers for them.
 *
 * @example
 * ```ts
 * const category = definition.ios.category?.id;
 * ```
 */
export type NativeDefinition = {
  type: string;
  actions: NativeAction[];
  ios: { category?: { id: string } };
};

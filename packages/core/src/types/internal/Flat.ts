/**
 * Spreads each variant of a union into one flat object type, so a hover
 * shows the fields and not the intersections that built them.
 */
export type Flat<TValue> = TValue extends unknown
  ? { [TKey in keyof TValue]: TValue[TKey] }
  : never;

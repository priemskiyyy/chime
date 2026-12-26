declare global {
  var __priemskiyyy_chime_ownership:
    | {
        version: 1;
        claims: WeakMap<object, Map<string, symbol>>;
      }
    | undefined;
}

export {};

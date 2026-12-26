type Notify = (error: unknown, operation: string) => void;

// Restores the ports' own type on a copy that is built generically and reports each failing native call under its port path.
export function observeNative<TPorts extends object>(
  ports: TPorts,
  notify: Notify,
  path?: string,
): TPorts;

export function observeNative(
  target: object,
  notify: Notify,
  path = "",
): object {
  const entries: Array<[string, unknown]> = Object.entries(target);

  return Object.fromEntries(
    entries.map(([key, value]) => {
      const operation = path === "" ? key : `${path}.${key}`;

      if (typeof value === "function") {
        return [
          key,
          (...args: unknown[]) =>
            new Promise((resolve) => {
              resolve(Reflect.apply(value, target, args));
            }).catch((error: unknown) => {
              notify(error, operation);

              throw error;
            }),
        ];
      }

      if (typeof value === "object" && value !== null) {
        return [key, observeNative(value, notify, operation)];
      }

      return [key, value];
    }),
  );
}

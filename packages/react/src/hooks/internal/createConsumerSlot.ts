import type { ConsumerRegistration } from "@priemskiyyy/chime";

type Options = { ready: boolean; scope: string | null };

type Entry = Options & { registration: ConsumerRegistration | null };

/**
 * The one registration of a component. It is made in a microtask, so whoever leaves in the same
 * commit has given the consumer back by then, and Strict Mode's simulated unmount never registers.
 */
export const createConsumerSlot = () => {
  let current: Entry | null = null;
  let isMounted = false;

  const close = () => {
    const entry = current;

    current = null;
    entry?.registration?.dispose();
  };

  const open = (
    options: Options,
    consume: (options: Options) => ConsumerRegistration,
    handleError: (error: unknown) => void,
  ) => {
    close();

    const entry: Entry = { ...options, registration: null };

    current = entry;
    queueMicrotask(() => {
      if (current !== entry) {
        return;
      }

      try {
        const registration = consume(options);

        // A press that waited is handled inside of `consume`, and its handler can end this component.
        if (current !== entry) {
          registration.dispose();

          return;
        }

        entry.registration = registration;
      } catch (error) {
        handleError(error);
      }
    });
  };

  return {
    open,
    close,
    isStale: ({ ready, scope }: Options) =>
      current !== null && (current.ready !== ready || current.scope !== scope),
    mount: () => {
      isMounted = true;
    },
    // React allows no update while it commits, and ending an attempt can cause one. A native event comes after this microtask.
    unmount: () => {
      isMounted = false;
      queueMicrotask(() => {
        if (!isMounted) {
          close();
        }
      });
    },
  };
};

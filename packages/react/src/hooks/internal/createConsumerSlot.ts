import type { ConsumerRegistration } from "@priemskiyyy/chime";

type Options = { chime: unknown; ready: boolean; scope: string | null };

type Entry = Options & { registration: ConsumerRegistration | null };

const isSame = (one: Options, other: Options) =>
  one.chime === other.chime &&
  one.ready === other.ready &&
  one.scope === other.scope;

/**
 * The one registration of a component. It is made in a microtask, so whoever leaves in the same
 * commit has given the consumer back by then. Strict Mode mounts again before that microtask, so
 * it registers once, and later its simulated unmount ends no running attempt.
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
    if (current !== null && isSame(current, options)) {
      return;
    }

    // A press that comes before the microtask belongs to the scope of this commit already.
    if (current !== null && current.chime === options.chime) {
      current.registration?.update({ ready: false, scope: options.scope });
    }

    close();

    const entry: Entry = { ...options, registration: null };

    current = entry;
    queueMicrotask(() => {
      if (current !== entry) {
        return;
      }

      if (!isMounted) {
        close();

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

  // React allows no update while it commits, and ending an attempt can cause one. A native event comes after this microtask.
  const unmount = () => {
    isMounted = false;
    queueMicrotask(() => {
      if (!isMounted) {
        close();
      }
    });
  };

  return {
    open,
    isOpen: () => current !== null,
    mount: () => {
      isMounted = true;
    },
    unmount,
    // A component that has left is marked by now. One that is only hidden may be back in this very flush, as Strict Mode does it.
    hide: () => {
      if (!isMounted) {
        close();

        return;
      }

      unmount();
    },
  };
};

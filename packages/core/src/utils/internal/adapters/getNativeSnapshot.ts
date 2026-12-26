import type { NativeSnapshot } from "src/types/NativeSnapshot";
import type { NotificationAdapter } from "src/types/NotificationAdapter";

export const getNativeSnapshot = <TAdapter extends NotificationAdapter>(
  adapter: TAdapter,
  acquired: boolean,
): NativeSnapshot<TAdapter> => {
  if (!acquired) {
    return { status: "unavailable" };
  }

  return { status: "available", adapter: adapter.native };
};

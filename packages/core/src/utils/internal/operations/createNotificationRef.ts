import type { NotificationRef } from "src/types/NotificationRef";
import { REFERENCE_PREFIX } from "src/utils/constants/protocol";

export const createNotificationRef = (
  namespace: string,
  owner: string,
  id: string,
): NotificationRef =>
  Object.freeze({
    namespace,
    owner,
    id,
    native: Object.freeze({
      id: `${REFERENCE_PREFIX}${JSON.stringify([namespace, owner, id])}`,
    }),
  });

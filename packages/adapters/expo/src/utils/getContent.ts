import { ChimeError } from "@priemskiyyy/chime";
import type {
  NativeDefinitions,
  NativeNotificationRequest,
} from "@priemskiyyy/chime";
import type { NotificationContentInput } from "expo-notifications";

export const getContent = (
  request: NativeNotificationRequest,
  definitions: NativeDefinitions,
): NotificationContentInput | ChimeError => {
  if (request.ios.thread !== undefined || request.android.group !== undefined) {
    return new ChimeError({
      code: "UNSUPPORTED_OPERATION",
      operation: "expo.grouping",
    });
  }

  const category = definitions.get(request.type)?.ios.category;

  return {
    ...request.content,
    data: { chime: request.envelope },
    ...(category === undefined ? {} : { categoryIdentifier: category.id }),
  };
};

import type { Notification } from "@notifee/react-native";
import type {
  NativeDefinitions,
  NativeNotificationRequest,
} from "@priemskiyyy/chime";

import { NATIVE } from "src/utils/constants/native";

export const getNotification = (
  request: NativeNotificationRequest,
  channel: string | undefined,
  definitions: NativeDefinitions,
): Notification => {
  const category = definitions.get(request.type)?.ios.category;
  const channelId = request.android.channel?.id ?? channel;

  return {
    id: String(request.ref.native.id),
    ...request.content,
    data: { chime: request.envelope },
    android: {
      ...(channelId === undefined ? {} : { channelId }),
      ...(request.android.group === undefined
        ? {}
        : { groupId: request.android.group.id }),
      pressAction: {
        id: NATIVE.pressAction,
        launchActivity: NATIVE.pressAction,
      },
      actions: request.actions.map((action) => ({
        title: action.title,
        pressAction: {
          id: action.id,
          ...(action.execution === "foreground"
            ? { launchActivity: "default" }
            : {}),
        },
        ...(action.text === undefined
          ? {}
          : { input: { placeholder: action.text.placeholder } }),
      })),
    },
    ios: {
      ...(category === undefined ? {} : { categoryId: category.id }),
      ...(request.ios.thread === undefined
        ? {}
        : { threadId: request.ios.thread.id }),
    },
  };
};

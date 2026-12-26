import type { AdapterContext } from "@priemskiyyy/chime";
import type { ExpoEndpoint } from "src/types/ExpoEndpoint";
import type { ExpoEvent } from "src/types/ExpoEvent";
import type { ExpoLike } from "src/types/ExpoLike";
import { NATIVE } from "src/utils/constants/native";

export const setUp = async ({
  sdk,
  channel,
  context,
}: {
  sdk: ExpoLike;
  channel:
    | { id: string; name: string; importance?: keyof typeof NATIVE.importance }
    | undefined;
  context: AdapterContext<ExpoEndpoint, ExpoEvent>;
}): Promise<undefined> => {
  if (!context.active()) {
    return undefined;
  }

  if (channel !== undefined) {
    await sdk.setNotificationChannelAsync(channel.id, {
      name: channel.name,
      importance: NATIVE.importance[channel.importance ?? "default"],
    });
  }

  for (const definition of context.definitions.values()) {
    if (!context.active()) {
      return undefined;
    }

    if (definition.ios.category === undefined) {
      continue;
    }

    await sdk.setNotificationCategoryAsync(
      definition.ios.category.id,
      definition.actions.map((action) => ({
        identifier: action.id,
        buttonTitle: action.title,
        options: {
          opensAppToForeground: action.execution === "foreground",
        },
        ...(action.text === undefined
          ? {}
          : {
              textInput: {
                submitButtonTitle: action.text.submit,
                placeholder: action.text.placeholder,
              },
            }),
      })),
    );
  }

  return undefined;
};

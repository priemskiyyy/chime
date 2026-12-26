import type { IOSNotificationCategory } from "@notifee/react-native";
import type { NativeDefinition } from "@priemskiyyy/chime";

export const getCategory = (
  definition: NativeDefinition,
): IOSNotificationCategory[] => {
  if (definition.ios.category === undefined) {
    return [];
  }

  return [
    {
      id: definition.ios.category.id,
      actions: definition.actions.map((action) => ({
        id: action.id,
        title: action.title,
        foreground: action.execution === "foreground",
        ...(action.text === undefined
          ? {}
          : {
              input: {
                placeholderText: action.text.placeholder,
                buttonText: action.text.submit,
              },
            }),
      })),
    },
  ];
};

import type {
  EventType,
  TriggerType,
  AndroidImportance,
} from "@notifee/react-native";

export const NATIVE = {
  dismissed: 0,
  press: 1,
  action: 2,
  delivered: 3,
  timestamp: 0,
  importance: { low: 2, default: 3, high: 4 },
  pressAction: "default",
} satisfies {
  dismissed: EventType.DISMISSED;
  press: EventType.PRESS;
  action: EventType.ACTION_PRESS;
  delivered: EventType.DELIVERED;
  timestamp: TriggerType.TIMESTAMP;
  importance: {
    low: AndroidImportance.LOW;
    default: AndroidImportance.DEFAULT;
    high: AndroidImportance.HIGH;
  };
  pressAction: "default";
};

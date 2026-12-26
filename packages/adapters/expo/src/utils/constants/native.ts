import type {
  AndroidImportance,
  NotificationBehavior,
  SchedulableTriggerInputTypes,
} from "expo-notifications";

export const NATIVE = {
  importance: { low: 4, default: 5, high: 6 },
  date: "date",
} satisfies {
  importance: {
    low: AndroidImportance.LOW;
    default: AndroidImportance.DEFAULT;
    high: AndroidImportance.HIGH;
  };
  date: `${SchedulableTriggerInputTypes.DATE}`;
};

export const SUPPRESS = Object.freeze({
  shouldShowBanner: false,
  shouldShowList: false,
  shouldPlaySound: false,
  shouldSetBadge: false,
}) satisfies NotificationBehavior;

export const PRESENT = Object.freeze({
  shouldShowBanner: true,
  shouldShowList: true,
  shouldPlaySound: false,
  shouldSetBadge: false,
}) satisfies NotificationBehavior;

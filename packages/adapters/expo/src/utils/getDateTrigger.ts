import type { DateTriggerInput } from "expo-notifications";
import { NATIVE } from "src/utils/constants/native";

// Expo exposes a string enum. The constant is checked against its literal value
// without importing the native package at runtime.
export function getDateTrigger(
  at: number,
  channel: string | undefined,
): DateTriggerInput;

export function getDateTrigger(
  at: number,
  channel: string | undefined,
): Omit<DateTriggerInput, "type"> & { type: string } {
  return {
    type: NATIVE.date,
    date: at,
    ...(channel === undefined ? {} : { channelId: channel }),
  };
}

import { getDateTrigger } from "src/utils/getDateTrigger";

// Without a trigger Expo shows the notification at once, and only a trigger can name the channel.
export const getTrigger = (
  trigger: { at: number } | undefined,
  channel: string | undefined,
) => {
  if (trigger !== undefined) {
    return getDateTrigger(trigger.at, channel);
  }

  if (channel === undefined) {
    return null;
  }

  return { channelId: channel };
};

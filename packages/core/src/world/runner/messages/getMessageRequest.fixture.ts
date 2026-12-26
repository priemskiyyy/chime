import type { LocalNotificationRequest } from "src/types/LocalNotificationRequest";
import { getMessageData } from "src/world/runner/messages/getMessageData.fixture";
import { getMessageId } from "src/world/runner/messages/getMessageId.fixture";
import type { schema } from "src/world/schema.fixture";

export const getMessageRequest = (
  index: number,
  title = `t${index}`,
): LocalNotificationRequest<typeof schema> => ({
  id: getMessageId(index),
  type: "message",
  data: getMessageData(index),
  content: { title },
});

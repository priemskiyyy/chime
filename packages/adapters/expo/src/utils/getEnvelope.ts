import type { Notification } from "expo-notifications";

const read = (source: unknown) => {
  if (typeof source !== "object" || source === null || !("chime" in source)) {
    return undefined;
  }

  if (typeof source.chime === "string") {
    return source.chime;
  }

  return undefined;
};

// iOS builds content.data for a remote push from the payload's `body` key only, so
// a raw APNs sender's root `chime` is only in trigger.payload. Android copies a raw
// FCM data map into content.data unless data.body is valid JSON, then the remote
// message holds it.
export const getEnvelope = ({ request }: Notification): string | undefined => {
  const { content, trigger } = request;
  const own = read(content.data);

  if (own !== undefined) {
    return own;
  }

  if (trigger === null || !("type" in trigger) || trigger.type !== "push") {
    return undefined;
  }

  return (
    read(trigger.payload) ??
    read(trigger.payload?.body) ??
    read(trigger.remoteMessage?.data)
  );
};

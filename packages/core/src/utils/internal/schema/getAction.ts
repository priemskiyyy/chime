import type { NotificationSchema } from "src/types/NotificationSchema";
import { getEntry } from "src/utils/internal/schema/getEntry";

export const getAction = (
  schema: NotificationSchema,
  type: string,
  name: string,
) => {
  const entry = getEntry(schema, type);

  if (
    entry === undefined ||
    "~standard" in entry ||
    entry.actions === undefined ||
    !Object.hasOwn(entry.actions, name)
  ) {
    return undefined;
  }

  return entry.actions[name];
};

import type { NotificationSchema } from "src/types/NotificationSchema";

export const getEntry = (schema: NotificationSchema, type: string) => {
  if (!Object.hasOwn(schema, type)) {
    return undefined;
  }

  return schema[type];
};

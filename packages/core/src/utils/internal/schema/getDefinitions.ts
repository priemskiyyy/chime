import { ChimeError } from "src/utils/ChimeError";
import { PROTOCOL_LIMITS } from "src/utils/constants/limits";
import type { AdapterDescriptor } from "src/types/AdapterDescriptor";
import type { NativeDefinition } from "src/types/NativeDefinition";
import type { NativeDefinitions } from "src/types/NativeDefinitions";
import type { NotificationSchema } from "src/types/NotificationSchema";

export const getDefinitions = ({
  schema,
  descriptor,
  namespace,
}: {
  schema: NotificationSchema;
  descriptor: AdapterDescriptor;
  namespace: string;
}): NativeDefinitions => {
  const definitions = new Map<string, NativeDefinition>();

  for (const [type, entry] of Object.entries(schema)) {
    if (type.length === 0 || type.length > PROTOCOL_LIMITS.identifier) {
      throw new ChimeError({
        code: "INVALID_CONFIGURATION",
        operation: "schema.name",
        message: `A notification name must be 1 to ${PROTOCOL_LIMITS.identifier} characters.`,
      });
    }

    const definition = "~standard" in entry ? { schema: entry } : entry;
    const actions: NativeDefinition["actions"] = [];

    for (const [id, action] of Object.entries(definition.actions ?? {})) {
      if (id.length === 0 || action.title.length === 0) {
        throw new ChimeError({
          code: "INVALID_CONFIGURATION",
          operation: "schema.action",
          message: "An action needs a non-empty id and a non-empty title.",
        });
      }

      if (!descriptor.actions[action.execution]) {
        const other =
          action.execution === "foreground" ? "background" : "foreground";

        const remedy = descriptor.actions[other]
          ? `Use execution "${other}", or an adapter that runs ${action.execution} actions.`
          : `Remove the action, or use an adapter that runs ${action.execution} actions.`;

        throw new ChimeError({
          code: "INVALID_CONFIGURATION",
          operation: "schema.action",
          message: `${descriptor.id} cannot run ${action.execution} actions, but "${type}" declares the action "${id}" with execution "${action.execution}". ${remedy}`,
        });
      }

      if (action.input !== undefined && !descriptor.actions.text) {
        throw new ChimeError({
          code: "INVALID_CONFIGURATION",
          operation: "schema.action",
          message: `${descriptor.id} cannot take text input, but "${type}" declares the action "${id}" with an input. Remove the input, or use an adapter that supports text replies.`,
        });
      }

      actions.push(
        Object.freeze({
          id,
          title: action.title,
          execution: action.execution,
          ...(action.text === undefined
            ? {}
            : { text: Object.freeze({ ...action.text }) }),
        }),
      );
    }

    Object.freeze(actions);
    definitions.set(
      type,
      Object.freeze({
        type,
        actions,
        ios: Object.freeze({
          ...(actions.length === 0
            ? {}
            : { category: Object.freeze({ id: `${namespace}.${type}` }) }),
        }),
      }),
    );
  }

  return Object.freeze({
    get: (type: string) => definitions.get(type),
    values: () => definitions.values(),
  });
};

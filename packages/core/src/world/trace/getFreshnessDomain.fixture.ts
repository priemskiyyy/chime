import type { Command } from "src/world/types/Command";
import type { FreshnessDomain } from "src/world/types/FreshnessDomain";

export const getFreshnessDomain = (
  command: Command,
): FreshnessDomain | null => {
  if (command.op === "permissions.refresh") {
    return {
      name: "permissions",
      ops: ["permission.read", "permission.request"],
      change: "permission",
      value: ({ resolved }) => resolved?.outcome.authorization ?? null,
      truth: ({ truth }) => truth.permission,
    };
  }

  if (command.op === "push.register" || command.op === "push.refresh") {
    return {
      name: "push",
      ops: ["push.register", "push.refresh"],
      change: "token",
      value: ({ resolved }) => resolved?.outcome.tokens?.[0] ?? null,
      truth: ({ truth }) => truth.token,
    };
  }

  if (command.op === "badge.refresh") {
    return {
      name: "badge",
      ops: ["badge.read"],
      change: "badge",
      value: ({ resolved }) => resolved?.outcome.badge ?? null,
      truth: ({ truth }) => truth.badge,
    };
  }

  return null;
};

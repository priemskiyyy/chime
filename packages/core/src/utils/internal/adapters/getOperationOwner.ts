import { COMBINE_OWNERS } from "src/utils/constants/combineOwners";
import type { CombineOptions } from "src/types/CombineOptions";
import type { NotificationAdapter } from "src/types/NotificationAdapter";
import type { Operation } from "src/types/Operation";
import { assertUnreachable } from "src/utils/common/assertUnreachable";

// The presenter owns permission operations when it can read them, otherwise the transport does.
export const getOperationOwner = (
  operation: Exclude<Operation, "background">,
  {
    transport,
    presenter,
  }: CombineOptions<NotificationAdapter, NotificationAdapter>,
): NotificationAdapter | null => {
  const owner = COMBINE_OWNERS[operation];

  if (owner === "registration") {
    return transport;
  }

  if (owner === "presentation") {
    return presenter;
  }

  if (owner === "permission") {
    if (presenter.descriptor.operations.includes("permission.read")) {
      return presenter;
    }

    if (transport.descriptor.operations.includes("permission.read")) {
      return transport;
    }

    return null;
  }

  return assertUnreachable(owner);
};

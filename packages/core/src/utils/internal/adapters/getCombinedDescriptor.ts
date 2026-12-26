import type { AdapterDescriptor } from "src/types/AdapterDescriptor";
import type { CombineOptions } from "src/types/CombineOptions";
import type { NotificationAdapter } from "src/types/NotificationAdapter";
import { getOperationOwner } from "src/utils/internal/adapters/getOperationOwner";

export const getCombinedDescriptor = (
  options: CombineOptions<NotificationAdapter, NotificationAdapter>,
): AdapterDescriptor => {
  const { transport, presenter } = options;

  const operations = [transport, presenter].flatMap((adapter) =>
    adapter.descriptor.operations.filter(
      (operation) =>
        operation === "background" ||
        getOperationOwner(operation, options) === adapter,
    ),
  );

  return {
    id: `${transport.descriptor.id}+${presenter.descriptor.id}`,
    operations: [...new Set(operations)],
    resources: [
      ...transport.descriptor.resources,
      ...presenter.descriptor.resources,
    ],
    actions: presenter.descriptor.actions,
  };
};

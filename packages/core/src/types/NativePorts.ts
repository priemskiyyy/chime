import type { NativeInteraction } from "src/types/NativeInteraction";
import type { NativeNotificationRequest } from "src/types/NativeNotificationRequest";
import type { NativeResult } from "src/types/NativeResult";
import type { NotificationRef } from "src/types/NotificationRef";
import type { PermissionOptions } from "src/types/PermissionOptions";
import type { PermissionState } from "src/types/PermissionState";
import type { PushEndpoint } from "src/types/PushEndpoint";
import type { RegistrationState } from "src/types/RegistrationState";

/**
 * Optional native operations are absent when unavailable, never successful
 * stubs.
 *
 * @example
 * ```ts
 * type Ports = NativePorts<FirebaseEndpoint>;
 * ```
 */
export type NativePorts<
  TEndpoint extends PushEndpoint = PushEndpoint,
  TNative = object,
> = {
  initial?: () => Promise<NativeInteraction<TNative> | null>;
  permissions?: {
    read: () => Promise<PermissionState>;
    request?: (options: PermissionOptions) => Promise<PermissionState>;
    settings?: () => Promise<void>;
  };
  push?: {
    register: () => Promise<RegistrationState<TEndpoint>>;
    refresh: () => Promise<RegistrationState<TEndpoint>>;
  };
  display?: (
    request: NativeNotificationRequest,
  ) => Promise<NativeResult<NotificationRef>>;
  schedule?: (
    request: NativeNotificationRequest,
    trigger: {
      /**
       * When to fire, in epoch milliseconds like `Date.now()`.
       */
      at: number;
    },
  ) => Promise<NativeResult<NotificationRef>>;
  displayed?: {
    list: () => Promise<{
      refs: NotificationRef[];
      completeness: "complete" | "partial";
    }>;
    dismiss: (ref: NotificationRef) => Promise<NativeResult<undefined>>;
  };
  scheduled?: {
    list: () => Promise<{
      refs: NotificationRef[];
      completeness: "complete" | "partial";
    }>;
    cancel: (ref: NotificationRef) => Promise<NativeResult<undefined>>;
  };
  badge?: {
    read: () => Promise<number>;
    set: (count: number) => Promise<NativeResult<undefined>>;
  };
};

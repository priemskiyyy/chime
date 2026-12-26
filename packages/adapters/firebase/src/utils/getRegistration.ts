import type { RegistrationState } from "@priemskiyyy/chime";
import type { FirebaseEndpoint } from "src/types/FirebaseEndpoint";

export const getRegistration = (
  token: string,
): RegistrationState<FirebaseEndpoint> => ({
  endpoints:
    token.length === 0
      ? []
      : [{ provider: "firebase", kind: "fcm-token", value: token }],
  freshness: "current",
  subscription: "not-applicable",
});

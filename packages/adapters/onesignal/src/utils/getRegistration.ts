import type { RegistrationState } from "@priemskiyyy/chime";
import type { OneSignalEndpoint } from "src/types/OneSignalEndpoint";

export const getRegistration = (state: {
  id?: string | null;
  token?: string | null;
  optedIn: boolean;
}): RegistrationState<OneSignalEndpoint> => {
  const endpoints: OneSignalEndpoint[] = [];

  if (state.id) {
    endpoints.push({
      provider: "onesignal",
      kind: "subscription-id",
      value: state.id,
    });
  }

  if (state.token) {
    endpoints.push({
      provider: "onesignal",
      kind: "native-token",
      value: state.token,
    });
  }

  return {
    endpoints,
    freshness: "current",
    subscription: state.optedIn ? "opted-in" : "opted-out",
  };
};

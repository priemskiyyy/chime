import { ChimeError } from "@priemskiyyy/chime";
import type { AdapterContext, RegistrationState } from "@priemskiyyy/chime";
import type {
  DevicePushToken,
  NativeDevicePushToken,
} from "expo-notifications";
import type { ExpoAdapterOptions } from "src/types/ExpoAdapterOptions";
import type { ExpoEndpoint } from "src/types/ExpoEndpoint";
import type { ExpoEvent } from "src/types/ExpoEvent";
import type { ExpoLike } from "src/types/ExpoLike";

export class ExpoRegistration {
  #options;
  #context;
  #generation = 0;
  #token: string | null = null;
  #asking = 0;
  #first: NativeDevicePushToken | null = null;

  constructor(
    options: ExpoAdapterOptions<ExpoLike>,
    context: AdapterContext<ExpoEndpoint, ExpoEvent>,
  ) {
    this.#options = options;
    this.#context = context;
  }

  read = async (): Promise<RegistrationState<ExpoEndpoint>> => {
    const { push, sdk } = this.#options;
    const generation = this.#generation;
    const device = await this.#ask();

    if (device === null) {
      throw new ChimeError({
        code: "UNSUPPORTED_OPERATION",
        operation: "expo.push.platform",
      });
    }

    // iOS emits the token it just resolved as a token event. Remembering it
    // keeps that echo from being mistaken for a rotation, unless a real
    // rotation already landed while this request was in flight.
    if (generation === this.#generation) {
      this.#token = device.data;
    }

    if (push.service === "expo") {
      const token = await sdk.getExpoPushTokenAsync({
        projectId: push.project.id,
        devicePushToken: device,
      });

      return {
        endpoints: [
          { provider: "expo", kind: "expo-token", value: token.data },
        ],
        freshness: "current",
        subscription: "not-applicable",
      };
    }

    return this.#native(device);
  };

  rotate = (token: DevicePushToken) => {
    const device = this.#parse(token);

    if (
      !this.#context.active() ||
      device === null ||
      device.data === this.#token
    ) {
      return;
    }

    const isFirst =
      this.#asking > 0 && (this.#token === null || this.#first !== null);

    this.#token = device.data;
    this.#generation += 1;

    if (this.#options.push.service === "native") {
      this.#context.sink.registration(this.#native(device));

      return;
    }

    // The first token of an installation can be announced before the request that made it answers. That request takes it from here: nothing is published yet that could be stale.
    if (isFirst) {
      this.#first = device;

      return;
    }

    this.#context.sink.registration({
      endpoints: [],
      freshness: "stale",
      subscription: "not-applicable",
    });

    if (!this.#context.active()) {
      return;
    }

    const generation = this.#generation;

    this.read().then(
      (state) => {
        if (generation === this.#generation) {
          this.#context.sink.registration(state);
        }
      },
      () => {
        if (generation !== this.#generation) {
          return;
        }

        this.#context.sink.error(
          new ChimeError({
            code: "NATIVE_REJECTION",
            operation: "expo.push.rotation",
          }),
        );
      },
    );
  };

  async #ask() {
    this.#asking += 1;

    try {
      const token = await this.#options.sdk.getDevicePushTokenAsync();

      return this.#first ?? this.#parse(token);
    } catch (error) {
      if (this.#first === null) {
        throw error;
      }

      return this.#first;
    } finally {
      this.#asking -= 1;

      if (this.#asking === 0) {
        this.#first = null;
      }
    }
  }

  #parse(token: DevicePushToken): NativeDevicePushToken | null {
    if (
      (token.type !== "ios" && token.type !== "android") ||
      typeof token.data !== "string"
    ) {
      return null;
    }

    return { type: token.type, data: token.data };
  }

  #native(token: NativeDevicePushToken): RegistrationState<ExpoEndpoint> {
    return {
      endpoints: [
        {
          provider: "expo",
          kind: token.type === "ios" ? "apns-token" : "fcm-token",
          value: token.data,
        },
      ],
      freshness: "current",
      subscription: "not-applicable",
    };
  }
}

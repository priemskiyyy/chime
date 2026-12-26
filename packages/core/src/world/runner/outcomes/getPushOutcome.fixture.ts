import type { MockEndpoint } from "src/types/MockEndpoint";
import type { PushSnapshot } from "src/types/PushSnapshot";
import type { Outcome } from "src/world/types/Outcome";

export const getPushOutcome = (
  snapshot: PushSnapshot<MockEndpoint>,
): Outcome => ({
  status: snapshot.status,
  code: snapshot.error?.code ?? null,
  authorization: null,
  tokens: snapshot.endpoints.map(({ value }) => value),
  badge: null,
});

import type { MockAdapter } from "src/types/MockAdapter";
import type { schema } from "src/world/schema.fixture";

export type MockConnection = ReturnType<
  MockAdapter<typeof schema>["adapter"]["acquire"]
>;

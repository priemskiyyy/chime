import type { ForegroundResolution } from "@priemskiyyy/chime";
import { createMockAdapter } from "@priemskiyyy/chime/mock";
import type {
  MockAction,
  MockAdapter,
  MockDelivery,
  MockEndpoint,
} from "@priemskiyyy/chime/mock";
import { expectTypeOf } from "vitest";

import { schema } from "tests/types/schema";

const data = { conversation: { id: "c1" } };

export const simulate = () => {
  const mock = createMockAdapter({ schema });

  expectTypeOf<MockAdapter<typeof schema>>().toEqualTypeOf<typeof mock>();
  expectTypeOf(
    mock.receive({ type: "reminder", data: "break" }),
  ).toEqualTypeOf<ForegroundResolution>();
  expectTypeOf(mock.fire).returns.toEqualTypeOf<ForegroundResolution>();
  expectTypeOf(mock.press)
    .parameter(0)
    .toEqualTypeOf<MockDelivery<typeof schema>>();
  expectTypeOf(mock.act)
    .parameter(0)
    .toEqualTypeOf<MockAction<typeof schema>>();
  expectTypeOf(mock.rotate)
    .parameter(0)
    .toExtend<{ endpoints: MockEndpoint[] }>();

  mock.press({ type: "message", data });
  mock.act({ type: "message", data, action: "reply", input: "On my way" });
  mock.act({ type: "message", data, action: "open" });

  // @ts-expect-error -- the data follows the notification type.
  mock.press({ type: "reminder", data });
  // @ts-expect-error -- a text action needs its input.
  mock.act({ type: "message", data, action: "reply" });
  // @ts-expect-error -- an action without text takes no input.
  mock.act({ type: "message", data, action: "open", input: "x" });
  // @ts-expect-error -- an action the notification does not declare.
  mock.act({ type: "message", data, action: "erase" });

  mock.permission.set("not-determined");
  mock.permission.answer("denied");
  expectTypeOf(mock.permission.set).returns.toBeVoid();

  // @ts-expect-error -- the mock keeps only the four states a person can leave it in.
  mock.permission.set("unknown");
  // @ts-expect-error -- a person answers a prompt yes or no.
  mock.permission.answer("provisional");

  // Without a schema there is nothing to type a press or an action by.
  expectTypeOf(createMockAdapter()).not.toHaveProperty("press");
  expectTypeOf(createMockAdapter()).not.toHaveProperty("act");
  expectTypeOf(createMockAdapter()).toHaveProperty("permission");

  return mock;
};

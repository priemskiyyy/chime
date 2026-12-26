import { expectTypeOf } from "vitest";
import { z } from "zod";

import { createMockAdapter } from "src/mock/createMockAdapter";
import type { ForegroundResolution } from "src/types/ForegroundResolution";
import type { MockAction } from "src/types/MockAction";
import type { MockAdapter } from "src/types/MockAdapter";
import type { MockDelivery } from "src/types/MockDelivery";
import type { MockEndpoint } from "src/types/MockEndpoint";
import type { NativeInteraction } from "src/types/NativeInteraction";
import type { NativeObservation } from "src/types/NativeObservation";
import type { NotificationRef } from "src/types/NotificationRef";
import { notification } from "src/utils/notification";

const schema = {
  message: notification({
    schema: z.object({ conversation: z.object({ id: z.string() }) }),
    actions: {
      read: { title: "Read", execution: "background" },
      reply: {
        title: "Reply",
        execution: "foreground",
        input: z.string(),
        text: { placeholder: "Reply", submit: "Send" },
      },
    },
  }),
  reminder: z.string(),
};

const data = { conversation: { id: "c1" } };

declare const raw: NativeObservation;
declare const rawInteraction: NativeInteraction;

export const verifyMockContracts = () => {
  const mock = createMockAdapter({ schema });

  mock.receive({ type: "reminder", data: "break" });
  mock.receive({
    type: "message",
    data,
    content: { title: "New message" },
    presentation: "application-controlled",
  });
  mock.receive(raw);
  mock.press({ type: "message", data });
  mock.act({ type: "message", data, action: "reply", input: "On my way" });
  mock.act({ type: "message", data, action: "read" });

  // @ts-expect-error A wrong type for the data fails: data follows the notification type.
  mock.receive({ type: "message", data: "wrong" });
  // @ts-expect-error A type the schema does not declare fails.
  mock.receive({ type: "missing", data: "x" });
  // @ts-expect-error The data of a press follows its type too.
  mock.press({ type: "reminder", data });
  // @ts-expect-error A text action needs its input.
  mock.act({ type: "message", data, action: "reply" });
  // @ts-expect-error An action without text takes no input.
  mock.act({ type: "message", data, action: "read", input: "x" });
  // @ts-expect-error The action must belong to the notification type.
  mock.act({ type: "reminder", data: "x", action: "reply", input: "x" });
  // @ts-expect-error An action the notification does not declare fails.
  mock.act({ type: "message", data, action: "erase" });

  expectTypeOf(mock.fire).toEqualTypeOf<
    (target: string | NotificationRef) => ForegroundResolution
  >();
  expectTypeOf(mock.receive)
    .parameter(0)
    .toEqualTypeOf<NativeObservation | MockDelivery<typeof schema>>();
  expectTypeOf(mock.receive).returns.toEqualTypeOf<ForegroundResolution>();
  expectTypeOf(
    mock.receive({ type: "reminder", data: "break" }),
  ).toEqualTypeOf<ForegroundResolution>();
  expectTypeOf(mock.act)
    .parameter(0)
    .toEqualTypeOf<MockAction<typeof schema>>();
  expectTypeOf(mock.rotate).parameter(0).toMatchTypeOf<{
    endpoints: MockEndpoint[];
  }>();

  const bare = createMockAdapter();

  bare.receive(raw);
  bare.interaction(rawInteraction);
  expectTypeOf(bare).not.toHaveProperty("press");
  expectTypeOf(bare).not.toHaveProperty("act");
  // @ts-expect-error A schema is passed as the option, never undefined.
  createMockAdapter({ schema: undefined });

  expectTypeOf<MockAdapter<typeof schema>>().toEqualTypeOf<typeof mock>();
  expectTypeOf<MockAdapter>().toEqualTypeOf<typeof bare>();
  expectTypeOf<MockAdapter["interaction"]>().not.toBeAny();

  return mock;
};

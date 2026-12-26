import { createMockAdapter } from "src/mock/createMockAdapter";
import { testNotificationAdapter } from "src/testing/testNotificationAdapter";
import { observation, press } from "src/utils/Chime.fixture";

testNotificationAdapter("mock", () => {
  const mock = createMockAdapter();

  return {
    adapter: mock.adapter,
    emit: () => {
      mock.receive(observation());
      mock.interaction(press());
      mock.foreground(observation());
    },
    listeners: () => mock.calls.acquire - mock.calls.dispose,
  };
});

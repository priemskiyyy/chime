import { Chime } from "@priemskiyyy/chime";
import type {
  NotificationAdapter,
  NotificationSchema,
} from "@priemskiyyy/chime";
import { createMockAdapter } from "@priemskiyyy/chime/mock";
import { act } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { z } from "zod";

import { ChimeProvider } from "src/context/ChimeProvider";
import { useChimeStatus } from "src/hooks/useChimeStatus";
import { useNotificationBadge } from "src/hooks/useNotificationBadge";
import { useNotificationEvent } from "src/hooks/useNotificationEvent";
import { useNotificationInteractions } from "src/hooks/useNotificationInteractions";
import { useNotificationPermission } from "src/hooks/useNotificationPermission";
import { usePushRegistration } from "src/hooks/usePushRegistration";

const create = () => {
  const mock = createMockAdapter();

  const chime = new Chime<NotificationSchema, NotificationAdapter>({
    adapter: mock.adapter,
    schema: { message: z.string() },
  });

  const View = () => {
    const status = useChimeStatus();
    const permission = useNotificationPermission();
    const push = usePushRegistration();
    const interactions = useNotificationInteractions();
    const badge = useNotificationBadge();

    useNotificationEvent("error", () => {});

    return (
      <span>
        {[
          status.state,
          permission.status,
          push.endpoints.length,
          interactions.length,
          badge.status,
        ].join("/")}
      </span>
    );
  };

  const view = (
    <ChimeProvider chime={chime}>
      <View />
    </ChimeProvider>
  );

  return { mock, chime, view };
};

test("a server render never throws and reads the cold snapshots, even from a started Chime", async () => {
  const { mock, chime, view } = create();

  expect(renderToString(view)).toContain(
    "idle/uninitialized/0/0/uninitialized",
  );
  expect(mock.calls.acquire).toBe(0);

  await chime.start();
  await chime.push.register();
  await chime.badge.set(4);

  expect(renderToString(view)).toContain(
    "idle/uninitialized/0/0/uninitialized",
  );
  chime.dispose();
});

test("a started client hydrates the server markup without a mismatch, then reads the live values", async () => {
  const { chime, view } = create();
  const onRecoverableError = vi.fn();
  const html = renderToString(view);

  await chime.start();
  await chime.push.register();
  await chime.badge.set(4);

  const container = document.createElement("div");

  container.innerHTML = html;
  document.body.append(container);

  const root = await act(() =>
    hydrateRoot(container, view, { onRecoverableError }),
  );

  expect(onRecoverableError).not.toHaveBeenCalled();
  expect(container.textContent).toBe("active/ready/1/0/ready");
  act(() => root.unmount());
  container.remove();
  chime.dispose();
});

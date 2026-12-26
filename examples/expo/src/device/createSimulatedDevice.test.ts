import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { DRAFTS } from "src/chime/constants/drafts";
import { startLab } from "src/lab/startLab.web";
import type { Lab } from "src/lab/types/Lab";

const labs: Lab[] = [];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
});

afterEach(() => {
  for (const lab of labs.splice(0)) {
    lab.dispose();
  }

  vi.useRealTimers();
});

const boot = async () => {
  const lab = startLab();

  labs.push(lab);

  if (lab.device === null) {
    throw new Error("The web lab has a simulated device.");
  }

  await lab.started;
  await lab.chime.permissions.request();

  return { chime: lab.chime, device: lab.device };
};

test("before the person is asked the OS accepts a display and shows nothing, as it does behind Expo", async () => {
  const lab = startLab();

  labs.push(lab);
  await lab.started;

  expect(await lab.chime.display(DRAFTS.message)).toMatchObject({
    status: "submitted",
  });
  expect(lab.device?.banner.get()).toBeNull();
});

test("a banner tucks itself away after a few seconds", async () => {
  const { chime, device } = await boot();

  await chime.display(DRAFTS.message);
  await vi.advanceTimersByTimeAsync(7_999);

  expect(device.banner.get()).not.toBeNull();

  await vi.advanceTimersByTimeAsync(1);

  expect(device.banner.get()).toBeNull();
});

test("a second banner replaces the first and restarts the clock", async () => {
  const { chime, device } = await boot();

  await chime.display(DRAFTS.message);
  await vi.advanceTimersByTimeAsync(5_000);
  await chime.display(DRAFTS.reminder);
  await vi.advanceTimersByTimeAsync(5_000);

  expect(device.banner.get()?.content.title).toBe("Reminder: #launch");

  await vi.advanceTimersByTimeAsync(3_000);

  expect(device.banner.get()).toBeNull();
});

test("rotating a token before the Chime starts only changes the next one", () => {
  const lab = startLab();

  labs.push(lab);
  lab.device?.rotateToken();

  expect(lab.device?.state.get().token).toBe(2);
});

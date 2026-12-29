import type { NativeInteraction } from "@priemskiyyy/chime";
import { createMockAdapter } from "@priemskiyyy/chime/mock";
import type { MockAdapter } from "@priemskiyyy/chime/mock";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { StrictMode } from "react";
import { Linking } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Application } from "src/Application";
import { relaySchema } from "src/chime/constants/relaySchema";
import type { RelaySchema } from "src/chime/types/RelaySchema";
import { createLab } from "src/lab/createLab";
import { createTimeline } from "src/lab/createTimeline";
import { startLab } from "src/lab/startLab.web";
import type { Lab } from "src/lab/types/Lab";
import { createValueStore } from "src/utils/createValueStore";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const labs: Lab[] = [];

beforeEach(() => {
  // Chime reads the clock for a schedule and an interaction's age, so Date moves with the timers.
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  vi.spyOn(console, "error");
  vi.spyOn(console, "warn");
});

afterEach(() => {
  cleanup();

  for (const lab of labs.splice(0)) {
    lab.dispose();
  }

  vi.useRealTimers();
  expect(console.error).not.toHaveBeenCalled();
  expect(console.warn).not.toHaveBeenCalled();
});

const advance = async (duration: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(duration);
  });
};

const mount = (lab: Lab) => (
  <StrictMode>
    <SafeAreaProvider>
      <Application lab={lab} />
    </SafeAreaProvider>
  </StrictMode>
);

const renderApp = async () => {
  const lab = startLab();

  labs.push(lab);
  render(mount(lab));
  await lab.started;
  await advance(0);

  return lab;
};

type Scope = Pick<typeof screen, "getByRole">;

const press = async (name: string | RegExp, scope: Scope = screen) => {
  await act(async () => {
    fireEvent.click(scope.getByRole("button", { name }));
  });
  await advance(0);
};

const toggle = async (name: string) => {
  await act(async () => {
    fireEvent.click(screen.getByRole("switch", { name }));
  });
  await advance(0);
};

const openTab = async (name: "Try" | "Inbox" | "Timeline" | "Break") => {
  await act(async () => {
    fireEvent.click(screen.getByRole("tab", { name: new RegExp(`^${name}`) }));
  });
  await advance(0);
};

const getCard = (name: string) => within(screen.getByRole("region", { name }));

const getBanner = () =>
  screen.queryByRole("region", { name: "Notification banner" });

// The banner the simulated OS is showing, which a test fails without.
const getBannerScope = () => {
  const banner = getBanner();

  if (banner === null) {
    throw new Error("No banner is on screen.");
  }

  return within(banner);
};

const getTimeline = () => within(screen.getByRole("list", { name: "Events" }));

const getTimelineLines = () =>
  getTimeline()
    .getAllByRole("listitem")
    .map((item) => item.textContent);

test("the app opens healthy on a simulated phone, with nothing broken", async () => {
  await renderApp();

  expect(screen.getByText("Simulated device")).toBeTruthy();
  expect(screen.getByText("Chime active")).toBeTruthy();
  expect(getCard("Permission").getByText("Not asked")).toBeTruthy();
  expect(
    getCard("Permission").getByText(
      "authorization not-determined, canAsk yes, status ready",
    ),
  ).toBeTruthy();
  expect(getCard("Push registration").getByText("Not registered")).toBeTruthy();
  expect(getCard("Relay").getByText("Server online")).toBeTruthy();
  expect(
    getCard("Push from your server").getByText("Shown while open"),
  ).toBeTruthy();
  expect(getBanner()).toBeNull();

  await openTab("Break");

  for (const name of [
    "Notifications denied",
    "Display fails",
    "App in the background",
    "Relay's server is offline",
  ]) {
    expect(screen.getByRole<HTMLInputElement>("switch", { name }).checked).toBe(
      false,
    );
  }
});

test("asking for permission lands: the card says allowed and the button rests", async () => {
  await renderApp();
  await press("Ask for permission");

  expect(getCard("Permission").getByText("Allowed")).toBeTruthy();
  expect(
    getCard("Permission")
      .getByRole("button", { name: "Ask for permission" })
      .getAttribute("aria-disabled"),
  ).toBe("true");
});

test("coming back to the front reads the permission again, so the card is current after Settings", async () => {
  const lab = await renderApp();

  await press("Ask for permission");

  expect(getCard("Permission").getByText("Allowed")).toBeTruthy();
  expect(
    getCard("Permission").getByText(
      "authorization authorized, canAsk no, status ready",
    ),
  ).toBeTruthy();

  await act(async () => {
    lab.device?.setDenied(true);
    lab.device?.setBackground(true);
  });
  await advance(0);

  expect(getCard("Permission").getByText("Allowed")).toBeTruthy();

  await act(async () => {
    lab.device?.setBackground(false);
  });
  await advance(0);

  expect(getCard("Permission").getByText("Denied")).toBeTruthy();
  expect(
    getCard("Permission").getByText(
      "authorization denied, canAsk no, status ready",
    ),
  ).toBeTruthy();
});

test("registering shows the token, and rotating it in Break replaces it", async () => {
  await renderApp();
  await press("Register this device");

  expect(getCard("Push registration").getByText("Registered")).toBeTruthy();
  expect(
    getCard("Push registration").getByText("simulated-token-0001"),
  ).toBeTruthy();

  await openTab("Break");
  await press("Rotate the push token");
  await openTab("Try");

  expect(
    getCard("Push registration").getByText("simulated-token-0002"),
  ).toBeTruthy();
  expect(
    getCard("Push registration").queryByText("simulated-token-0001"),
  ).toBeNull();

  await openTab("Timeline");

  expect(
    getTimeline().getByText(/The provider rotated the push token/),
  ).toBeTruthy();
  expect(
    getTimeline().getByText(
      /Push is registered: mock-token simulated-token-0002/,
    ),
  ).toBeTruthy();
});

test("display now lands: a receipt, a banner, the list and a line in the timeline", async () => {
  await renderApp();
  await press("Ask for permission");
  await press("Display now");

  const receipt = within(
    screen.getByRole("status", { name: "Delivery receipt" }),
  );

  expect(receipt.getByText("Submitted")).toBeTruthy();
  expect(receipt.getByText(/not proof it is visible/)).toBeTruthy();
  expect(getBanner()).not.toBeNull();
  expect(getBannerScope().getByText("Ada in #design")).toBeTruthy();

  await advance(0);

  expect(getCard("Show it").getByText("Shown: 1 notification")).toBeTruthy();
  expect(getCard("Show it").getByText("relay-message")).toBeTruthy();

  await openTab("Timeline");

  expect(
    getTimeline().getByText(
      /Message "Ada in #design" arrived from Relay itself while the app was in front/,
    ),
  ).toBeTruthy();
});

test("schedule in ten seconds waits, then arrives; cancelling a schedule keeps it away", async () => {
  await renderApp();
  await press("Ask for permission");
  await press("Schedule in 10 s");

  expect(
    screen.getByRole("status", { name: "Delivery receipt" }).textContent,
  ).toContain("Submitted");
  await advance(0);
  expect(
    getCard("Show it").getByText("Scheduled: 1 notification"),
  ).toBeTruthy();
  expect(getBanner()).toBeNull();

  await advance(10_000);
  // The lists are read in a timeout of their own, after the OS has presented the notification.
  await advance(500);

  expect(getBanner()).not.toBeNull();
  expect(getBannerScope().getByText("Reminder: #launch")).toBeTruthy();
  expect(getBannerScope().getByRole("button", { name: "Open" })).toBeTruthy();
  expect(getBannerScope().queryByRole("button", { name: "Reply" })).toBeNull();
  expect(
    getCard("Show it").getByText("Scheduled: 0 notifications"),
  ).toBeTruthy();
  expect(getCard("Show it").getByText("Shown: 1 notification")).toBeTruthy();

  await press("Dismiss shown");

  expect(
    screen.getByRole("status", { name: "Delivery receipt" }).textContent,
  ).toContain("Removed 1 notification");
  expect(getCard("Show it").getByText("Shown: 0 notifications")).toBeTruthy();

  await press("Schedule in 10 s");
  await press("Cancel scheduled");

  expect(
    screen.getByRole("status", { name: "Delivery receipt" }).textContent,
  ).toContain("Removed 1 notification");
  await advance(20_000);

  expect(getBanner()).toBeNull();
});

test("dismissing and cancelling with nothing there says so", async () => {
  await renderApp();
  await press("Dismiss shown");

  expect(
    screen.getByRole("status", { name: "Delivery receipt" }).textContent,
  ).toContain("Nothing shown");

  await press("Cancel scheduled");

  expect(
    screen.getByRole("status", { name: "Delivery receipt" }).textContent,
  ).toContain("Nothing scheduled");
});

test("the badge is written and read back", async () => {
  await renderApp();

  expect(getCard("App icon badge").getByText("Not read")).toBeTruthy();

  await press("Add one", getCard("App icon badge"));

  expect(getCard("App icon badge").getByText("1 unread")).toBeTruthy();
  expect(
    screen.getByRole("status", { name: "Badge receipt" }).textContent,
  ).toContain("Badge is 1");

  await press("Clear");

  expect(getCard("App icon badge").getByText("0 unread")).toBeTruthy();

  await press("Read it");

  expect(
    screen.getByRole("status", { name: "Badge receipt" }).textContent,
  ).toContain("Badge is 0");
});

test("a message pushed from the server is shown, and tapping it opens the conversation in Relay", async () => {
  await renderApp();
  await press("Ask for permission");
  await press("Ada writes in #design");

  expect(
    screen.getByRole("status", { name: "Push receipt" }).textContent,
  ).toContain("Shown");
  expect(getBannerScope().getByText("Ada in #design")).toBeTruthy();

  await press(/^Open the notification/, getBannerScope());

  expect(getBanner()).toBeNull();
  expect(getCard("Relay").getByText("Relay opened #design")).toBeTruthy();

  await openTab("Timeline");

  expect(getTimeline().getByText(/Message tapped/)).toBeTruthy();
  expect(getTimeline().getByText(/Relay opened #design/)).toBeTruthy();
});

test("a reply typed into a banner reaches Relay's consumer and lands in the conversation", async () => {
  await renderApp();
  await press("Ask for permission");
  await press("Ada writes in #design");
  await press("Reply", getBannerScope());

  const input = getBannerScope().getByRole("textbox", { name: "Reply" });

  expect(
    getBannerScope()
      .getByRole("button", { name: "Send" })
      .getAttribute("aria-disabled"),
  ).toBe("true");

  await act(async () => {
    fireEvent.change(input, { target: { value: "On my way" } });
  });
  await press("Send", getBannerScope());

  expect(getBanner()).toBeNull();
  expect(
    getCard("Relay").getByText('Relay sent "On my way" to #design'),
  ).toBeTruthy();

  await openTab("Inbox");

  expect(screen.getByText("Nothing is waiting")).toBeTruthy();

  await openTab("Timeline");

  expect(
    getTimeline().getByText(/the reply button was used with "On my way"/),
  ).toBeTruthy();
  expect(
    getTimeline().getByText(/Relay sent "On my way" to #design/),
  ).toBeTruthy();
});

test("answering a reply dismisses the notification that carried it, as Android requires", async () => {
  const lab = await renderApp();

  await press("Ask for permission");
  await press("Display now");
  await advance(0);

  expect(await lab.chime.displayed.list()).toMatchObject({
    value: { refs: [{ id: "relay-message" }] },
  });

  await press("Reply", getBannerScope());
  await act(async () => {
    fireEvent.change(getBannerScope().getByRole("textbox", { name: "Reply" }), {
      target: { value: "On my way" },
    });
  });
  await press("Send", getBannerScope());

  expect(await lab.chime.displayed.list()).toMatchObject({
    value: { refs: [] },
  });
});

test("with Relay's server offline a reply parks in the Inbox, and a retry after it is back succeeds", async () => {
  await renderApp();
  await press("Ask for permission");
  await openTab("Break");
  await toggle("Relay's server is offline");
  await openTab("Try");

  expect(getCard("Relay").getByText("Server offline")).toBeTruthy();

  await press("Ada writes in #design");
  await press("Reply", getBannerScope());
  await act(async () => {
    fireEvent.change(getBannerScope().getByRole("textbox", { name: "Reply" }), {
      target: { value: "On my way" },
    });
  });
  await press("Send", getBannerScope());

  expect(screen.getByRole("tab", { name: "Inbox" }).textContent).toContain("1");

  await openTab("Inbox");

  const parked = within(screen.getByRole("region", { name: "Message action" }));

  expect(parked.getByText("Failed")).toBeTruthy();
  expect(
    parked.getByText(/The handler threw \(HANDLER_FAILED\)\. Retry once/),
  ).toBeTruthy();
  expect(parked.getByText(/1 attempts/)).toBeTruthy();

  await openTab("Break");
  await toggle("Relay's server is offline");
  await openTab("Inbox");
  await press("Retry");

  expect(screen.getByText("Nothing is waiting")).toBeTruthy();

  await openTab("Try");

  expect(
    getCard("Relay").getByText('Relay sent "On my way" to #design'),
  ).toBeTruthy();

  await openTab("Timeline");

  expect(
    getTimeline().getByText(/Relay sent "On my way" to #design/),
  ).toBeTruthy();
  expect(screen.getAllByText("interaction.failed").length).toBeGreaterThan(0);
  expect(screen.getAllByText("interaction.completed").length).toBeGreaterThan(
    0,
  );
});

test("a parked interaction can be discarded, and Relay never runs it", async () => {
  await renderApp();
  await press("Ask for permission");
  await openTab("Break");
  await toggle("Relay's server is offline");
  await openTab("Try");
  await press("Ada writes in #design");
  await press("Reply", getBannerScope());
  await act(async () => {
    fireEvent.change(getBannerScope().getByRole("textbox", { name: "Reply" }), {
      target: { value: "Never sent" },
    });
  });
  await press("Send", getBannerScope());
  await openTab("Inbox");
  await press("Discard");

  expect(screen.getByText("Nothing is waiting")).toBeTruthy();

  await openTab("Try");

  expect(getCard("Relay").queryByText(/Never sent/)).toBeNull();
});

test("denied notifications make display fail with the documented code, and nothing is shown", async () => {
  await renderApp();
  await press("Ask for permission");
  await openTab("Break");
  await toggle("Notifications denied");
  await openTab("Try");

  expect(getCard("Permission").getByText("Denied")).toBeTruthy();

  await press("Display now");

  const receipt = within(
    screen.getByRole("status", { name: "Delivery receipt" }),
  );

  expect(receipt.getByText("Failed: PERMISSION_REQUIRED")).toBeTruthy();
  expect(
    receipt.getByText(/Notifications are turned off for this app/),
  ).toBeTruthy();
  expect(getBanner()).toBeNull();

  await openTab("Break");
  await toggle("Notifications denied");
  await openTab("Try");

  expect(getCard("Permission").getByText("Allowed")).toBeTruthy();
});

test("a failing display is rejected by the native side, and works again when switched off", async () => {
  await renderApp();
  await press("Ask for permission");
  await openTab("Break");
  await toggle("Display fails");
  await openTab("Try");
  await press("Display now");

  expect(
    within(screen.getByRole("status", { name: "Delivery receipt" })).getByText(
      "Failed: NATIVE_REJECTION",
    ),
  ).toBeTruthy();
  expect(getBanner()).toBeNull();

  await press("Schedule in 10 s");

  expect(
    within(screen.getByRole("status", { name: "Delivery receipt" })).getByText(
      "Failed: NATIVE_REJECTION",
    ),
  ).toBeTruthy();

  await openTab("Break");
  await toggle("Display fails");
  await openTab("Try");
  await press("Display now");

  expect(
    within(screen.getByRole("status", { name: "Delivery receipt" })).getByText(
      "Submitted",
    ),
  ).toBeTruthy();
});

test("while the app is behind, a push is shown by the OS without telling the app, and a tap waits for the app to return", async () => {
  await renderApp();
  await press("Ask for permission");
  await openTab("Break");
  await toggle("App in the background");
  await openTab("Try");
  await press("Ada writes in #design");

  expect(
    screen.getByRole("status", { name: "Push receipt" }).textContent,
  ).toContain("Shown by the OS");
  expect(getBanner()).not.toBeNull();

  await press(/^Open the notification/, getBannerScope());
  await openTab("Inbox");

  expect(
    within(screen.getByRole("region", { name: "Message press" })).getByText(
      "Waiting",
    ),
  ).toBeTruthy();
  expect(screen.getByRole("tab", { name: "Inbox" }).textContent).toContain("1");

  await openTab("Break");
  await toggle("App in the background");
  await openTab("Inbox");

  expect(screen.getByText("Nothing is waiting")).toBeTruthy();

  await openTab("Try");

  expect(getCard("Relay").getByText("Relay opened #design")).toBeTruthy();

  await openTab("Timeline");

  expect(
    getTimeline().getByText(
      /The OS showed a push while the app was behind; the app was not told/,
    ),
  ).toBeTruthy();
  expect(getTimeline().queryByText(/arrived from a push/)).toBeNull();
});

const scheduleAndFireBehindTheApp = async () => {
  await renderApp();
  await press("Ask for permission");
  await press("Schedule in 10 s");
  await openTab("Break");
  await toggle("App in the background");
  await openTab("Try");
  await advance(10_000);
  await advance(500);
};

test("a reminder that fires while the app is behind is listed once the app is back", async () => {
  await scheduleAndFireBehindTheApp();

  expect(
    getCard("Show it").getByText("Scheduled: 1 notification"),
  ).toBeTruthy();

  await openTab("Break");
  await toggle("App in the background");
  await openTab("Try");

  expect(
    getCard("Show it").getByText("Scheduled: 0 notifications"),
  ).toBeTruthy();
  expect(getCard("Show it").getByText("Shown: 1 notification")).toBeTruthy();
});

test("dismissing reads what the OS shows now, not the list the app last saw", async () => {
  await scheduleAndFireBehindTheApp();
  await press("Dismiss shown");

  expect(
    screen.getByRole("status", { name: "Delivery receipt" }).textContent,
  ).toContain("Removed 1 notification");
  expect(getCard("Show it").getByText("Shown: 0 notifications")).toBeTruthy();
});

test("the foreground policy decides whether a push shows while the app is open", async () => {
  await renderApp();
  await press("Ask for permission");
  await toggle("Show pushes while the app is open");

  expect(
    getCard("Push from your server").getByText("Kept while open"),
  ).toBeTruthy();

  await press("Reminder for #launch");

  expect(
    screen.getByRole("status", { name: "Push receipt" }).textContent,
  ).toContain("Kept from showing");
  expect(getBanner()).toBeNull();

  await openTab("Timeline");

  expect(
    getTimeline().getByText(
      /Reminder "Reminder: #launch" arrived from a push while the app was in front/,
    ),
  ).toBeTruthy();

  await openTab("Try");
  await toggle("Show pushes while the app is open");
  await press("Reminder for #launch");

  expect(
    screen.getByRole("status", { name: "Push receipt" }).textContent,
  ).toContain("Shown");
  expect(getBanner()).not.toBeNull();
});

test("a push with no Chime data is left to the OS and recorded as unrecognized", async () => {
  await renderApp();
  await press("Ask for permission");
  await press("A push with no Chime data");

  expect(
    screen.getByRole("status", { name: "Push receipt" }).textContent,
  ).toContain("Not recognized");
  expect(getBanner()).toBeNull();

  await openTab("Timeline");

  expect(
    getTimeline().getByText(
      /Left a notification to the OS: it carries no Chime data/,
    ),
  ).toBeTruthy();
});

test("a push the OS may not show is dropped before the app is asked for permission", async () => {
  await renderApp();
  await press("Reminder for #launch");

  expect(
    screen.getByRole("status", { name: "Push receipt" }).textContent,
  ).toContain("Dropped");
  expect(getBanner()).toBeNull();
});

test("the timeline lists the events newest first, with the diagnostics beside them", async () => {
  await renderApp();
  await press("Ask for permission");
  await press("Display now");
  await openTab("Break");
  await toggle("Notifications denied");
  await openTab("Timeline");

  const lines = getTimelineLines();

  expect(lines).toHaveLength(2);
  expect(lines[0]).toContain("Settings: notifications were turned off");
  expect(lines[1]).toContain("arrived from Relay itself");
  expect(getCard("Diagnostics").getByText("operation.submitted")).toBeTruthy();
});

test("the dismiss button removes a banner without telling the app", async () => {
  await renderApp();
  await press("Ask for permission");
  await press("Display now");
  await press("Dismiss the banner");

  expect(getBanner()).toBeNull();
});

test("a banner button without text acts at once", async () => {
  await renderApp();
  await press("Ask for permission");
  await press("Ada writes in #design");
  await press("Open", getBannerScope());

  expect(getBanner()).toBeNull();
  expect(getCard("Relay").getByText("Relay opened #design")).toBeTruthy();

  await openTab("Timeline");

  expect(getTimeline().getByText(/the open button was used/)).toBeTruthy();
});

test("mounting the app twice over one lab registers one consumer at a time", async () => {
  const lab = await renderApp();

  cleanup();
  render(mount(lab));
  await advance(0);
  await press("Ask for permission");
  await press("Ada writes in #design");
  await press(/^Open the notification/, getBannerScope());

  expect(getCard("Relay").getByText("Relay opened #design")).toBeTruthy();
});

const createLabOnRealDevice = (mock: MockAdapter<RelaySchema>) => {
  const lab = createLab({
    adapter: mock.adapter,
    execution: createValueStore({
      phase: "foreground",
      interaction: "available",
    }),
    device: null,
    timeline: createTimeline(),
    runtime: "ios 26.5, React Native 0.86.3",
  });

  labs.push(lab);

  return lab;
};

const renderOnRealDevice = async (mock: MockAdapter<RelaySchema>) => {
  const lab = createLabOnRealDevice(mock);

  render(mount(lab));
  await lab.started;
  await advance(0);

  return lab;
};

test("on a real device the app says so, has nothing to break, and explains remote push instead of faking it", async () => {
  await renderOnRealDevice(createMockAdapter({ schema: relaySchema }));

  expect(screen.getByText("Real SDK")).toBeTruthy();
  expect(screen.getByText("ios 26.5, React Native 0.86.3")).toBeTruthy();
  expect(screen.queryByText("Simulated device")).toBeNull();
  expect(
    getCard("Push from your server").getByText(
      /a remote push needs a physical device/,
    ),
  ).toBeTruthy();
  expect(
    getCard("Push registration").getByText(
      /Real SDK: a push token needs a physical device/,
    ),
  ).toBeTruthy();
  expect(
    screen.queryByRole("button", { name: "Ada writes in #design" }),
  ).toBeNull();

  await press("Register this device");

  expect(getCard("Push registration").getByText("test-token")).toBeTruthy();

  await openTab("Break");

  expect(screen.getByText("Nothing to break on a real device")).toBeTruthy();
  expect(screen.queryByRole("switch")).toBeNull();
});

test("the OS of a real device reaches Relay through the typed mock: a due schedule, a push, a tap and a reply", async () => {
  const mock = createMockAdapter({ schema: relaySchema });

  await renderOnRealDevice(mock);
  await press("Schedule in 10 s");

  expect(
    getCard("Show it").getByText("Scheduled: 1 notification"),
  ).toBeTruthy();

  await act(async () => {
    mock.fire("relay-reminder");
  });
  await advance(500);

  expect(
    getCard("Show it").getByText("Scheduled: 0 notifications"),
  ).toBeTruthy();
  expect(getCard("Show it").getByText("Shown: 1 notification")).toBeTruthy();
  expect(getCard("Show it").getByText("relay-reminder")).toBeTruthy();

  await act(async () => {
    mock.receive({
      type: "reminder",
      data: {
        conversation: { id: "launch" },
        note: "Review the release notes today.",
      },
      content: { title: "Reminder: #launch" },
    });
  });
  await act(async () => {
    mock.press({
      type: "reminder",
      data: {
        conversation: { id: "launch" },
        note: "Review the release notes today.",
      },
    });
  });
  await advance(0);

  expect(
    getCard("Relay").getByText(
      'Relay opened #launch for the reminder "Review the release notes today."',
    ),
  ).toBeTruthy();

  await act(async () => {
    mock.act({
      type: "message",
      data: { conversation: { id: "design" } },
      action: "reply",
      input: "On my way",
    });
  });
  await advance(0);

  expect(
    getCard("Relay").getByText('Relay sent "On my way" to #design'),
  ).toBeTruthy();

  await openTab("Timeline");

  expect(
    getTimeline().getByText(
      /Reminder "Reminder: #launch" arrived from Relay itself while the app was in front/,
    ),
  ).toBeTruthy();
  expect(
    getTimeline().getByText(
      /Reminder "Reminder: #launch" arrived from a push while the app was in front/,
    ),
  ).toBeTruthy();
  expect(
    getTimeline().getByText(/the reply button was used with "On my way"/),
  ).toBeTruthy();
});

test("a permission denied for good takes the Ask button away, and the simulated phone says it has no Settings app", async () => {
  await renderApp();
  await press("Ask for permission");
  await openTab("Break");
  await toggle("Notifications denied");
  await openTab("Try");

  expect(
    getCard("Permission").getByText(
      "authorization denied, canAsk no, status ready",
    ),
  ).toBeTruthy();
  expect(
    getCard("Permission").queryByRole("button", { name: "Ask for permission" }),
  ).toBeNull();
  expect(
    getCard("Permission").queryByRole("button", { name: "Open Settings" }),
  ).toBeNull();
  expect(getCard("Permission").getByText(/has no Settings app/)).toBeTruthy();
  expect(
    getCard("Permission").getByRole("button", { name: "Read it again" }),
  ).toBeTruthy();
});

test("on a real device a permission denied for good offers Open Settings, which sends the person to Settings", async () => {
  const openSettings = vi.fn(() => Promise.resolve());
  const mock = createMockAdapter({ schema: relaySchema });

  // react-native-web has no Settings app to open, so the call is stood in for.
  Linking.openSettings = openSettings;
  mock.permission.set("denied");
  await renderOnRealDevice(mock);

  expect(
    getCard("Permission").queryByRole("button", { name: "Ask for permission" }),
  ).toBeNull();
  expect(getCard("Permission").queryByText(/has no Settings app/)).toBeNull();

  await press("Open Settings", getCard("Permission"));

  expect(openSettings).toHaveBeenCalledTimes(1);
});

test("a phone whose adapter has no badge, such as Expo on Android, is offered none", async () => {
  const mock = createMockAdapter({ schema: relaySchema });
  const { descriptor } = mock.adapter;

  await renderOnRealDevice({
    ...mock,
    adapter: {
      ...mock.adapter,
      descriptor: {
        ...descriptor,
        operations: descriptor.operations.filter(
          (operation) => !operation.startsWith("badge."),
        ),
      },
    },
  });

  expect(getCard("Show it")).toBeTruthy();
  expect(screen.queryByText("App icon badge")).toBeNull();
});

test("coming back to the front reads the badge again, and a first launch does not", async () => {
  const lab = await renderApp();

  expect(lab.chime.badge.get().status).toBe("uninitialized");

  await press("Add one", getCard("App icon badge"));

  const written = lab.chime.badge.get().checked?.at ?? 0;

  await advance(5_000);
  await act(async () => {
    lab.device?.setBackground(true);
  });
  await advance(0);

  expect(lab.chime.badge.get().checked?.at).toBe(written);

  await act(async () => {
    lab.device?.setBackground(false);
  });
  await advance(0);

  expect(lab.chime.badge.get().checked?.at).toBeGreaterThan(written);
});

test("the press that launched the app is in the Timeline once, although the screens mount after the Chime started", async () => {
  const mock = createMockAdapter({ schema: relaySchema });

  const launchPress: NativeInteraction = {
    payload:
      '{"v":1,"type":"message","event":{"id":"launch-1"},"data":{"conversation":{"id":"design"}}}',
    content: { title: "Ada in #design" },
    native: {},
    ref: null,
    origin: "remote",
    occurrence: { id: "launch-occurrence", confidence: "native" },
    provenance: "initial",
    presentation: "provider-controlled",
    expires: null,
    kind: "press",
    action: null,
    input: undefined,
  };

  mock.controls.initial = () => Promise.resolve(launchPress);

  const lab = createLabOnRealDevice(mock);

  await lab.started;
  await advance(0);
  render(mount(lab));
  await advance(0);

  expect(getCard("Relay").getByText("Relay opened #design")).toBeTruthy();

  await openTab("Timeline");

  expect(getTimeline().getAllByText(/Message tapped/)).toHaveLength(1);
});

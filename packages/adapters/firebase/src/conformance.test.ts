import { testNotificationAdapter } from "@priemskiyyy/chime/testing";

import { fakeFirebase } from "src/fakeFirebase.fixture";
import { firebase } from "src/firebase";

testNotificationAdapter("firebase", () => {
  const fixture = fakeFirebase();

  return {
    adapter: firebase({ ...fixture, platform: "ios" }),
    listeners: fixture.listeners,
    emit: () => {
      fixture.emit.message({});
    },
  };
});

testNotificationAdapter("firebase on Android", () => {
  const fixture = fakeFirebase();

  return {
    adapter: firebase({ ...fixture, platform: "android" }),
    listeners: fixture.listeners,
    emit: () => {
      fixture.emit.message({});
    },
  };
});

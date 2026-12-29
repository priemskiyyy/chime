import type { NotificationRef } from "@priemskiyyy/chime";
import {
  useChime,
  useChimeStatus,
  useNotificationEvent,
} from "@priemskiyyy/chime-react";
import { useCallback, useEffect, useState } from "react";
import { useLab } from "src/hooks/useLab";
import { useObservable } from "src/hooks/useObservable";
import { settle } from "src/utils/settle";

/** What the OS shows and has scheduled for Relay, read once the Chime is active, after each action that calls `refresh`, whenever a notification is received and whenever the app comes to the front or goes, or something such as the notification shade covers it. A notification that fires while the app is not running raises no event, so `read` asks the OS for an action that must not trust the last lists, and does not store what it reads. A failed read is an empty list. */
export const useNotificationLists = () => {
  const chime = useChime();
  const status = useChimeStatus();
  const lab = useLab();
  const execution = useObservable(lab.execution);

  const [lists, setLists] = useState<{
    shown: NotificationRef[];
    scheduled: NotificationRef[];
  }>({ shown: [], scheduled: [] });

  const read = useCallback(async () => {
    const [shown, scheduled] = await Promise.all([
      chime.displayed.list(),
      chime.scheduled.list(),
    ]);

    return {
      shown: shown.status === "ready" ? shown.value.refs : [],
      scheduled: scheduled.status === "ready" ? scheduled.value.refs : [],
    };
  }, [chime]);

  const refresh = useCallback(() => {
    settle(read().then(setLists));
  }, [read]);

  // The event fires while the OS is still presenting, before it lists the notification. In the next turn a Samsung Galaxy A14 still listed none.
  useNotificationEvent("received", () => {
    setTimeout(refresh, 500);
  });

  useEffect(() => {
    if (status.state !== "active") {
      return;
    }

    refresh();
  }, [status.state, execution, refresh]);

  return { ...lists, refresh, read };
};

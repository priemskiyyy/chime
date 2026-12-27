import { createMockAdapter } from "src/mock/createMockAdapter";
import type { ExecutionContext } from "src/types/ExecutionContext";
import { Chime } from "src/utils/Chime";
import { noop } from "src/utils/common/noop";
import { connectPorts } from "src/world/fake/connectPorts.fixture";
import { createCallModes } from "src/world/fake/createCallModes.fixture";
import { createExecutionView } from "src/world/fake/createExecutionView.fixture";
import { createLaunch } from "src/world/fake/createLaunch.fixture";
import { createWorldChanges } from "src/world/fake/createWorldChanges.fixture";
import { createWorldLog } from "src/world/fake/createWorldLog.fixture";
import { schema } from "src/world/schema.fixture";
import type { CallContext } from "src/world/types/CallContext";
import type { LaunchPress } from "src/world/types/LaunchPress";
import type { TimerMode } from "src/world/types/TimerMode";
import type { Truth } from "src/world/types/Truth";
import type { WorldTruth } from "src/world/types/WorldTruth";

export const createWorld = ({ timers }: { timers: TimerMode }) => {
  const mock = createMockAdapter({ schema });
  const state = { disposed: false, handleCallback: noop };

  const truth: WorldTruth = {
    permission: "authorized",
    answer: "authorized",
    token: "token-0",
    badge: 0,
    clock: 1_000_000,
  };

  const isDisposed = () => state.disposed;
  const log = createWorldLog({ truth, isDisposed });
  const modes = createCallModes({ next: log.next });
  const execution = createExecutionView({ record: log.record });

  const launch = createLaunch({
    isInFront: () => {
      const { runtime, visibility } = execution.get();

      return runtime !== "headless" && visibility !== "background";
    },
  });

  const setExecution = (value: ExecutionContext) => {
    execution.set(value);
    launch.handleExecution();
  };

  const changes = createWorldChanges({
    mock,
    truth,
    record: log.record,
    timers,
    isDisposed,
    isPrompting: modes.isPrompting,
  });

  const context: CallContext = {
    truth,
    next: log.next,
    record: log.record,
    begin: log.begin,
    perform: modes.perform,
  };

  const adapter: typeof mock.adapter = {
    ...mock.adapter,
    acquire: (acquireContext) =>
      connectPorts(
        context,
        mock.adapter.acquire(acquireContext),
        launch.wrapInitialPort(context),
      ),
  };

  const chime = new Chime({
    adapter,
    schema,
    namespace: "world",
    now: () => truth.clock,
    execution: execution.view,
    foreground: () => {
      state.handleCallback();

      return { action: "present" };
    },
  });

  // The app shows itself first, and only then somebody asks for the press that opened it.
  const openWithPress = (press: LaunchPress) => {
    launch.launch(press);
    setExecution({ runtime: "application", visibility: "active" });
  };

  return {
    mock,
    chime,
    adapter,
    truth,
    calls: log.calls,
    changes: log.changes,
    next: log.next,
    record: log.record,
    hold: modes.hold,
    setMode: modes.setMode,
    release: modes.release,
    releaseAll: modes.releaseAll,
    outstanding: modes.outstanding,
    ...changes,
    setExecution,
    openWithPress,
    canLaunch: launch.canLaunch,
    unread: launch.unread,
    // What the foreground policy does beside its answer.
    onForeground: (handler: () => void) => {
      state.handleCallback = handler;
    },
    execution: execution.get,
    listeners: execution.listeners,
    get disposed() {
      return state.disposed;
    },
    markDisposed: () => {
      state.disposed = true;
      log.record("dispose", "app", 0);
    },
    acquired: () => mock.calls.acquire > mock.calls.dispose,
    hasSink: () => mock.raw.sinks.length > 0,
    snapshot: (): Truth => ({
      permission: truth.permission,
      token: truth.token,
      badge: truth.badge,
    }),
  };
};

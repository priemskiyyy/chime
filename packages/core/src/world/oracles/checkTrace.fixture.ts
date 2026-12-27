import { checkBadgePrematureUnlock } from "src/world/oracles/badgeWrites/checkBadgePrematureUnlock.fixture";
import { checkBadgeUnlock } from "src/world/oracles/badgeWrites/checkBadgeUnlock.fixture";
import { checkGateBound } from "src/world/oracles/gate/checkGateBound.fixture";
import { checkGateCalls } from "src/world/oracles/gate/checkGateCalls.fixture";
import { checkGateRefusals } from "src/world/oracles/gate/checkGateRefusals.fixture";
import { checkPermissionGate } from "src/world/oracles/gate/checkPermissionGate.fixture";
import { checkConsumeContract } from "src/world/oracles/interactions/checkConsumeContract.fixture";
import { checkExpiry } from "src/world/oracles/interactions/checkExpiry.fixture";
import { checkFences } from "src/world/oracles/interactions/checkFences.fixture";
import { checkHandlerAbandonment } from "src/world/oracles/interactions/checkHandlerAbandonment.fixture";
import { checkHandlerRuns } from "src/world/oracles/interactions/checkHandlerRuns.fixture";
import { checkInteractionDelivery } from "src/world/oracles/interactions/checkInteractionDelivery.fixture";
import { checkLatePresses } from "src/world/oracles/interactions/checkLatePresses.fixture";
import { checkLaunchReads } from "src/world/oracles/interactions/checkLaunchReads.fixture";
import { checkOneAtATime } from "src/world/oracles/interactions/checkOneAtATime.fixture";
import { checkReceiveCounts } from "src/world/oracles/interactions/checkReceiveCounts.fixture";
import { checkSignOut } from "src/world/oracles/interactions/checkSignOut.fixture";
import { checkTimedOut } from "src/world/oracles/interactions/checkTimedOut.fixture";
import { checkConvergence } from "src/world/oracles/lifecycle/checkConvergence.fixture";
import { checkLeaks } from "src/world/oracles/lifecycle/checkLeaks.fixture";
import { checkLifecycle } from "src/world/oracles/lifecycle/checkLifecycle.fixture";
import { checkOneOwner } from "src/world/oracles/lifecycle/checkOneOwner.fixture";
import { checkQueueAfterDispose } from "src/world/oracles/lifecycle/checkQueueAfterDispose.fixture";
import { checkAborts } from "src/world/oracles/results/checkAborts.fixture";
import { checkCommandOutcomes } from "src/world/oracles/results/checkCommandOutcomes.fixture";
import { checkRefreshFreshness } from "src/world/oracles/results/checkRefreshFreshness.fixture";
import { checkStartJoin } from "src/world/oracles/results/checkStartJoin.fixture";
import { checkStartOutcomes } from "src/world/oracles/results/checkStartOutcomes.fixture";
import { checkBadgeSnapshot } from "src/world/oracles/snapshots/checkBadgeSnapshot.fixture";
import { checkBadgeStatus } from "src/world/oracles/snapshots/checkBadgeStatus.fixture";
import { checkForegroundReread } from "src/world/oracles/snapshots/checkForegroundReread.fixture";
import { checkPermissionPublishes } from "src/world/oracles/snapshots/checkPermissionPublishes.fixture";
import { checkPermissionSnapshot } from "src/world/oracles/snapshots/checkPermissionSnapshot.fixture";
import { checkPushSnapshot } from "src/world/oracles/snapshots/checkPushSnapshot.fixture";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

export const checkTrace = (trace: Trace): Violation[] => [
  ...checkGateCalls(trace),
  ...checkPermissionGate(trace),
  ...checkGateBound(trace),
  ...checkGateRefusals(trace),
  ...checkRefreshFreshness(trace),
  ...checkForegroundReread(trace),
  ...checkStartOutcomes(trace),
  ...checkCommandOutcomes(trace),
  ...checkPermissionSnapshot(trace),
  ...checkPushSnapshot(trace),
  ...checkBadgeSnapshot(trace),
  ...checkBadgeStatus(trace),
  ...checkHandlerRuns(trace),
  ...checkInteractionDelivery(trace),
  ...checkOneAtATime(trace),
  ...checkExpiry(trace),
  ...checkFences(trace),
  ...checkLatePresses(trace),
  ...checkLaunchReads(trace),
  ...checkTimedOut(trace),
  ...checkAborts(trace),
  ...checkQueueAfterDispose(trace),
  ...checkSignOut(trace),
  ...checkReceiveCounts(trace),
  ...checkConsumeContract(trace),
  ...checkHandlerAbandonment(trace),
  ...checkPermissionPublishes(trace),
  ...checkBadgeUnlock(trace),
  ...checkBadgePrematureUnlock(trace),
  ...checkStartJoin(trace),
  ...checkLifecycle(trace),
  ...checkOneOwner(trace),
  ...checkLeaks(trace),
  ...checkConvergence(trace),
];

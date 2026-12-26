import { commandOwner } from "src/world/fake/commandOwner.fixture";
import { issueCommand } from "src/world/runner/issueCommand.fixture";
import { getMessageId } from "src/world/runner/messages/getMessageId.fixture";
import { getMessageRequest } from "src/world/runner/messages/getMessageRequest.fixture";
import { getBadgeOutcome } from "src/world/runner/outcomes/getBadgeOutcome.fixture";
import { getPermissionOutcome } from "src/world/runner/outcomes/getPermissionOutcome.fixture";
import { getPushOutcome } from "src/world/runner/outcomes/getPushOutcome.fixture";
import { getSubmissionOutcome } from "src/world/runner/outcomes/getSubmissionOutcome.fixture";
import { trackCommand } from "src/world/runner/trackCommand.fixture";
import type { ScriptRun } from "src/world/types/ScriptRun";

export const issueFinalCommands = (run: ScriptRun, base: number) => {
  const { chime } = run.world;

  trackCommand(
    run,
    issueCommand(run, base, "permissions.refresh"),
    chime.permissions.refresh(),
    getPermissionOutcome,
  );
  trackCommand(
    run,
    issueCommand(run, base + 1, "push.refresh"),
    chime.push.refresh(),
    getPushOutcome,
  );
  trackCommand(
    run,
    issueCommand(run, base + 2, "badge.refresh"),
    commandOwner.run(base + 2, () => chime.badge.refresh()),
    getBadgeOutcome,
  );
  trackCommand(
    run,
    issueCommand(run, base + 3, "display", { ref: getMessageId(base + 3) }),
    chime.display(getMessageRequest(base + 3, "final")),
    getSubmissionOutcome,
  );
};

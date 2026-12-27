import { Chime } from "src/utils/Chime";
import { noop } from "src/utils/common/noop";
import { schema } from "src/world/schema.fixture";
import type { ScriptRun } from "src/world/types/ScriptRun";

// Another Chime over the same SDK while the first one holds it.
export const startSecond = ({ world, trace }: ScriptRun) => {
  if (!world.acquired()) {
    return;
  }

  const second = new Chime({ adapter: world.adapter, schema });

  second
    .start()
    .then((report) => {
      trace.seconds.push({
        tick: world.next(),
        code: report.status === "failed" ? report.error.code : null,
      });
      second.dispose();
    })
    .catch(noop);
};

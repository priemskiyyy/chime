import { expect, test } from "vitest";
import fc from "fast-check";
import { z } from "zod";
import { Chime } from "src/utils/Chime";
import { createMockAdapter } from "src/mock/createMockAdapter";
import { observation } from "src/utils/Chime.fixture";

test("arbitrary lifecycle sequences never revive a disposed owner or prompt passively", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.array(fc.constantFrom("start", "observe", "subscribe", "dispose"), {
        maxLength: 40,
      }),
      async (commands) => {
        const mock = createMockAdapter();

        const client = new Chime({
          adapter: mock.adapter,
          schema: {
            message: z.object({ conversation: z.object({ id: z.string() }) }),
          },
        });

        let started = false;
        let disposed = false;
        let seen = 0;
        let expected = 0;

        client.events.on("received", () => {
          seen += 1;
        });

        for (const [index, command] of commands.entries()) {
          if (command === "start") {
            const result = await client.start();

            expect(result.status).toBe(disposed ? "failed" : "active");

            if (!disposed) {
              started = true;
            }
          }

          if (command === "dispose") {
            disposed = true;
            client.dispose();
          }

          if (command === "observe") {
            // The raw core sink bypasses the adapter's own cleanup guards.
            mock.raw.sinks[0]?.foreground(
              observation({
                occurrence: { id: String(index), confidence: "native" },
              }),
            );

            if (started && !disposed) {
              expected += 1;
            }
          }

          if (command === "subscribe") {
            client.status.subscribe(() => undefined)();
            client.permissions.subscribe(() => undefined)();
            client.push.subscribe(() => undefined)();
          }

          expect(seen).toBe(expected);
          expect(mock.calls.acquire).toBe(started ? 1 : 0);
          expect(mock.calls.permission).toBe(0);
          expect(mock.calls.registration).toBe(0);
          expect(mock.calls.dispose).toBe(started && disposed ? 1 : 0);
        }

        client.dispose();
      },
    ),
    { numRuns: 100, seed: 270931 },
  );
});

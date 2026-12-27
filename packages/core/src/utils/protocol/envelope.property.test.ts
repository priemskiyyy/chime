import fc from "fast-check";
import { getUtf8Size } from "src/utils/common/getUtf8Size";
import { createNotificationRef } from "src/utils/internal/operations/createNotificationRef";
import { decodeEnvelope } from "src/utils/protocol/decodeEnvelope";
import { decodeNotificationRef } from "src/utils/protocol/decodeNotificationRef";
import { encodeEnvelope } from "src/utils/protocol/encodeEnvelope";
import { expect, test } from "vitest";
import { z } from "zod";

test("JSON inputs round-trip through the wire without rewriting application keys", () => {
  const schema = { value: z.json() };

  const parse: (text: string) => z.infer<typeof schema.value> = JSON.parse;

  fc.assert(
    fc.property(fc.json(), (json) => {
      const data = parse(json);

      const encoded = encodeEnvelope(schema, {
        type: "value",
        event: { id: "event" },
        data,
      });

      if (encoded.status !== "encoded") {
        throw new Error("Generated JSON must fit the default protocol bounds.");
      }

      const decoded = decodeEnvelope(schema, encoded.value);

      if (decoded.status !== "valid") {
        throw new Error(
          "An encoded envelope must decode with the same schema.",
        );
      }

      expect(JSON.stringify(decoded.notification.data)).toBe(
        JSON.stringify(data),
      );
    }),
    { numRuns: 200, seed: 270929 },
  );
});

test("native ID encoding remains injective across delimiter and Unicode inputs", () => {
  fc.assert(
    fc.property(
      fc.tuple(
        fc.string({ maxLength: 30 }),
        fc.string({ maxLength: 30 }),
        fc.string({ maxLength: 30 }),
      ),
      fc.tuple(
        fc.string({ maxLength: 30 }),
        fc.string({ maxLength: 30 }),
        fc.string({ maxLength: 30 }),
      ),
      (left, right) => {
        const first = createNotificationRef(...left);
        const second = createNotificationRef(...right);

        expect(first.native.id === second.native.id).toBe(
          JSON.stringify(left) === JSON.stringify(right),
        );
        expect(
          decodeNotificationRef(String(first.native.id), {
            namespace: left[0],
            owner: left[1],
          })?.id,
        ).toBe(left[2]);
      },
    ),
    { numRuns: 200, seed: 270930 },
  );
});

test("UTF-8 bounds agree with the platform encoder, including surrogate replacement", () => {
  for (const text of [
    "",
    "ascii",
    "é",
    "中文",
    "🔔",
    "\ud800",
    "\udfff",
    "\ud800a",
    "a\udfff",
  ]) {
    expect(getUtf8Size(text)).toBe(Buffer.byteLength(text, "utf8"));
  }

  fc.assert(
    fc.property(fc.string(), (text) => {
      expect(getUtf8Size(text)).toBe(Buffer.byteLength(text, "utf8"));
    }),
  );
});

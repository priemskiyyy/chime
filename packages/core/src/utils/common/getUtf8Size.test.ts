import { expect, test } from "vitest";

import { getUtf8Size } from "src/utils/common/getUtf8Size";

test("each character counts its UTF-8 width", () => {
  expect(getUtf8Size("")).toBe(0);
  expect(getUtf8Size("a")).toBe(1);
  expect(getUtf8Size("é")).toBe(2);
  expect(getUtf8Size("世")).toBe(3);
  expect(getUtf8Size("😀")).toBe(4);
  expect(getUtf8Size("aé世😀")).toBe(10);
});

test("a lone surrogate counts as the three-byte replacement character", () => {
  expect(getUtf8Size("\ud800")).toBe(3);
  expect(getUtf8Size("\udc00a")).toBe(4);
});

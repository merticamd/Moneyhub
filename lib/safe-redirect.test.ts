import { describe, expect, it } from "vitest";

import { safeNextPath } from "./safe-redirect";

describe("safeNextPath", () => {
  it("laat interne paden door", () => {
    expect(safeNextPath("/facturen/123?x=1")).toBe("/facturen/123?x=1");
  });

  it.each([null, undefined, "", "https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)"])(
    "valt terug op / bij %s",
    (input) => {
      expect(safeNextPath(input)).toBe("/");
    },
  );
});

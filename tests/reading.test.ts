import { it, expect } from "vitest";
import { preferences, defaults } from "@/modules/reading/preferences";
it("only accepts known reading preferences", () => {
  expect(preferences(null)).toEqual(defaults);
  expect(preferences({ width: "宽屏", font: "test", size: "0" })).toEqual({
    ...defaults,
    width: "宽屏",
  });
});

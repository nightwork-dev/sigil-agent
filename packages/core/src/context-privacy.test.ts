import { describe, expect, it } from "vitest";

import {
  AttentionPrivacyLevelSchema,
  getAttentionPrivacyLevel,
  parseAttentionPrivacyLevel,
} from "./context-privacy.js";

describe("attention privacy", () => {
  it("defaults to focused without a browser and normalizes persisted values", () => {
    expect(getAttentionPrivacyLevel()).toBe("focused");
    expect(parseAttentionPrivacyLevel("minimal")).toBe("minimal");
    expect(parseAttentionPrivacyLevel("expanded")).toBe("expanded");
    expect(parseAttentionPrivacyLevel("unexpected")).toBe("focused");
  });

  it("exposes a closed privacy-level schema", async () => {
    expect(
      await AttentionPrivacyLevelSchema["~standard"].validate("focused"),
    ).toEqual({ value: "focused" });
    expect(
      "issues" in
        (await AttentionPrivacyLevelSchema["~standard"].validate("private")),
    ).toBe(true);
  });
});

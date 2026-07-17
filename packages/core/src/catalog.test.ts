import { describe, expect, it } from "vitest";

import { AgentCapabilityCatalogSchema } from "./catalog.js";

describe("agent capability catalog contract", () => {
  it("validates closed catalog entry kinds, origins, and capabilities", async () => {
    const valid = await AgentCapabilityCatalogSchema["~standard"].validate({
      runtime: { name: "Local Codex", model: "codex/gpt-5.6-sol" },
      entries: [
        {
          id: "liveops-readiness",
          kind: "skill",
          name: "liveops-readiness",
          description: "Assess launch readiness.",
          origin: "runtime-authored",
          capabilities: ["read"],
        },
      ],
      diagnostics: { errors: 0, warnings: 0 },
    });
    const invalid = await AgentCapabilityCatalogSchema["~standard"].validate({
      runtime: { name: "Agent" },
      entries: [
        {
          id: "unknown",
          kind: "plugin",
          name: "unknown",
          description: "Unknown",
          origin: "provider-specific",
          capabilities: ["execute-anything"],
        },
      ],
      diagnostics: { errors: 0, warnings: 0 },
    });
    const disclosure = await AgentCapabilityCatalogSchema["~standard"].validate(
      {
        runtime: { name: "Agent" },
        entries: [
          {
            id: "unsafe",
            kind: "skill",
            name: "unsafe",
            description: "Unsafe",
            origin: "runtime-authored",
            capabilities: ["read"],
            sourcePath: "/Users/example/private/SKILL.md",
          },
        ],
        diagnostics: { errors: 0, warnings: 0 },
      },
    );

    expect(valid.issues).toBeUndefined();
    expect(invalid.issues?.[0]?.path).toEqual(["entries", 0]);
    expect(disclosure.issues?.[0]?.path).toEqual(["entries", 0]);
  });
});

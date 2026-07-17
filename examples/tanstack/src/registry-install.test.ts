import { describe, expect, it } from "vitest";
import installedHud from "./registry/sigil/ui/agent-hud.tsx?raw";
import installedState from "./registry/sigil/lib/agent-hud-state.ts?raw";
import appSource from "./App.tsx?raw";
import registryHud from "../../../registry/src/agent-hud.tsx?raw";
import registryState from "../../../registry/src/agent-hud-state.ts?raw";

describe("installed Agent HUD registry source", () => {
  it("matches the distributable registry item instead of importing the workspace source", () => {
    expect(installedHud).toBe(registryHud);
    expect(installedState).toBe(registryState);
    expect(appSource).not.toContain("../../../registry/src");
  });
});

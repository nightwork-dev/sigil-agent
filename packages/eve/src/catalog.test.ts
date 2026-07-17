import { describe, expect, it, vi } from "vitest";
import type { AgentInfoResult } from "eve/client";

import {
  createEveCatalogProvider,
  normalizeEveOrigin,
  projectEveCatalog,
} from "./catalog.js";

describe("Eve catalog projection", () => {
  it("projects runtime-authored skills and declared subagents", () => {
    const catalog = projectEveCatalog(
      infoFixture({
        skillPath: "skills/liveops/SKILL.md",
        subagentPath: "subagents/reviewer.ts",
      }),
    );

    expect(catalog).toMatchObject({
      runtime: { name: "Local Codex", model: "openai/codex" },
      diagnostics: { errors: 1, warnings: 2 },
      entries: [
        {
          id: "liveops",
          kind: "skill",
          origin: "runtime-authored",
          sourcePath: "skills/liveops/SKILL.md",
        },
        {
          id: "reviewer",
          kind: "subagent",
          origin: "runtime-declared",
          sourcePath: "subagents/reviewer.ts",
          summary: { instructions: true, skills: 1, tools: 2, connections: 3 },
        },
      ],
    });
  });

  it("drops absolute and traversing source paths", () => {
    const absolute = projectEveCatalog(
      infoFixture({
        skillPath: "/Users/example/private/SKILL.md",
        subagentPath: "subagents/../private.ts",
      }),
    );

    expect(absolute.entries[0]).not.toHaveProperty("sourcePath");
    expect(absolute.entries[1]).not.toHaveProperty("sourcePath");
  });

  it("requires an explicit safe origin and uses the injected Eve client", async () => {
    const info = vi.fn(async () => infoFixture({}));
    const provider = createEveCatalogProvider({
      origin: "http://sigil-chat-agent.localhost:1355/",
      client: { info },
    });

    await expect(provider.getCatalog()).resolves.toMatchObject({
      runtime: { name: "Local Codex" },
    });
    expect(info).toHaveBeenCalledOnce();
    expect(normalizeEveOrigin("https://agent.example.test/")).toBe(
      "https://agent.example.test",
    );
    expect(() => normalizeEveOrigin("file:///tmp/agent")).toThrow(
      "HTTP or HTTPS",
    );
    expect(() =>
      normalizeEveOrigin("https://token@agent.example.test"),
    ).toThrow("must not contain credentials");
  });
});

function infoFixture(options: {
  skillPath?: string;
  subagentPath?: string;
}): AgentInfoResult {
  return {
    kind: "eve-agent-info",
    version: 1,
    mode: "development",
    agent: {
      agentRoot: "/private/agent",
      appRoot: "/private/app",
      name: "Local Codex",
      model: { id: "openai/codex" },
    },
    capabilities: { devRoutes: true },
    channels: {
      authored: [],
      available: [],
      disabledFramework: [],
      framework: [],
    },
    connections: [],
    diagnostics: { discoveryErrors: 1, discoveryWarnings: 2 },
    hooks: [],
    instructions: { dynamic: [], static: null },
    sandbox: null,
    schedules: [],
    skills: {
      dynamic: [],
      static: [
        {
          name: "liveops",
          description: "Assess launch readiness.",
          logicalPath: options.skillPath ?? "skills/liveops/SKILL.md",
          sourceKind: "markdown",
          markdown: "# LiveOps",
        },
      ],
    },
    subagents: {
      total: 1,
      local: [
        {
          name: "reviewer",
          description: "Review a launch plan.",
          logicalPath: options.subagentPath ?? "subagents/reviewer.ts",
          sourceKind: "module",
          entryPath: "subagents/reviewer.ts",
          nodeId: "reviewer",
          rootPath: "subagents/reviewer",
          summary: {
            channels: 0,
            connections: 3,
            hooks: 0,
            instructions: true,
            schedules: 0,
            skills: 1,
            tools: 2,
          },
        },
      ],
    },
    tools: {
      authored: [],
      available: [],
      disabledFramework: [],
      dynamicResolvers: [],
      framework: [],
    },
    workflow: {
      id: "workflow",
      sourceDir: "/private/workflow",
    },
    workspace: null,
  } as unknown as AgentInfoResult;
}

import { describe, expect, it, vi } from "vitest";

import { AgentThreadControlsProvider } from "./thread-controls.js";
import type { AgentThreadControls } from "./contracts.js";

describe("agent thread controls provider", () => {
  it("provides runtime-neutral thread controls without adapting them", () => {
    const value: AgentThreadControls = {
      activeThreadId: "thread-1",
      threads: [{ id: "thread-1", title: "Review", updatedAt: "2026-07-16" }],
      createThread: vi.fn(),
      forkActiveThread: vi.fn(),
      selectThread: vi.fn(),
    };
    const element = AgentThreadControlsProvider({ children: "content", value });
    expect(element.props.value).toBe(value);
    expect(element.props.children).toBe("content");
  });
});

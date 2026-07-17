import { describe, expect, it } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import {
  getReferenceIssueQueryKey,
  ReferenceAgentHost,
  type ReferenceIssue,
} from "./runtime";

function createHost() {
  const queryClient = new QueryClient();
  return { host: new ReferenceAgentHost(queryClient), queryClient };
}

describe("ReferenceAgentHost", () => {
  it("creates, selects, and forks sessions", () => {
    const { host } = createHost();

    host.createThread();
    expect(host.getSnapshot().activeThreadId).toBe("session-2");

    host.selectThread("session-1");
    host.forkActiveThread(1);

    const snapshot = host.getSnapshot();
    expect(snapshot.activeThreadId).toBe("session-3");
    expect(snapshot.threads.find((thread) => thread.id === "session-3")).toMatchObject({
      forkedFromThreadId: "session-1",
      title: "Budget review fork",
    });
  });

  it("requests approval, always allows the tool, and reconciles outcomes through TanStack Query", async () => {
    const { host, queryClient } = createHost();

    await host.getRuntimeSession().send({ message: "Please update the budget" });
    expect(host.getApprovals()).toHaveLength(1);

    await host.getApprovals()[0]?.alwaysAllow?.();

    expect(host.getSnapshot().alwaysAllowedTools).toEqual(["budget.update"]);
    expect(queryClient.getQueryData<ReferenceIssue>(getReferenceIssueQueryKey())).toMatchObject({
      budget: 12_500,
      revision: 2,
      status: "approved",
    });

    await host.getRuntimeSession().send({ message: "Update the budget again" });
    expect(host.getApprovals()).toHaveLength(0);
    expect(queryClient.getQueryData<ReferenceIssue>(getReferenceIssueQueryKey())).toMatchObject({
      budget: 13_000,
      revision: 3,
    });
  });

  it("cancels an in-flight turn and records reconnect recovery", async () => {
    const { host } = createHost();

    const turn = host.getRuntimeSession().send({ message: "Run a long audit" });
    expect(host.getRuntimeSession().status).toBe("streaming");

    host.getRuntimeSession().stop?.();
    await expect(turn).resolves.toEqual({ status: "cancelled" });
    expect(host.getRuntimeSession().status).toBe("idle");

    host.reconnect();
    const text = host
      .getRuntimeSession()
      .data.messages.flatMap((message) => message.parts)
      .filter((part) => part.type === "text")
      .map((part) => part.text)
      .join("\n");
    expect(text).toContain("Reconnected to the runtime.");
  });
});

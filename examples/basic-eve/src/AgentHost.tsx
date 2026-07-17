import { AgentRuntimeSessionProvider } from "@niwork/agent";
import { useEveRuntimeSession } from "@niwork/agent-eve";
import type { ReactNode } from "react";

type AgentHudRootProps = {
  children: ReactNode;
};

type AgentHudPanelProps = {
  placeholder: string;
};

const AgentHud = {
  Root({ children }: AgentHudRootProps) {
    return <div data-example-agent-hud="root">{children}</div>;
  },
  Trigger() {
    return <button type="button">Ask agent</button>;
  },
  Panel({ placeholder }: AgentHudPanelProps) {
    return <section aria-label={placeholder} />;
  },
};

export function BasicEveAgentHost() {
  const session = useEveRuntimeSession({
    agent: "support",
    onEvent: (event) => {
      console.info("agent event", event.type);
    },
    onFinish: (snapshot) => {
      console.info("agent finished", snapshot.status);
    },
  });

  return (
    <AgentRuntimeSessionProvider session={session}>
      <AgentHud.Root>
        <AgentHud.Trigger />
        <AgentHud.Panel placeholder="Ask about this workspace" />
      </AgentHud.Root>
    </AgentRuntimeSessionProvider>
  );
}

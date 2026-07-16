import { createContext, useContext, type ReactNode } from "react";

import type { AgentRuntimeSession } from "./contracts.js";

const AgentRuntimeSessionContext = createContext<AgentRuntimeSession | null>(
  null,
);

export function AgentRuntimeSessionProvider({
  children,
  session,
}: {
  children: ReactNode;
  session: AgentRuntimeSession;
}) {
  return (
    <AgentRuntimeSessionContext.Provider value={session}>
      {children}
    </AgentRuntimeSessionContext.Provider>
  );
}

export function useAgentRuntimeSession(): AgentRuntimeSession {
  const session = useContext(AgentRuntimeSessionContext);
  if (!session) {
    throw new Error(
      "useAgentRuntimeSession must be used within <AgentRuntimeSessionProvider>.",
    );
  }
  return session;
}

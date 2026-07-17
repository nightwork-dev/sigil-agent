import {
  createContext,
  createElement,
  useContext,
  type ReactNode,
} from "react";

import type { AgentThreadControls } from "./contracts.js";

const AgentThreadControlsContext = createContext<AgentThreadControls | null>(
  null,
);

export function AgentThreadControlsProvider({
  children,
  value,
}: {
  readonly children: ReactNode;
  readonly value: AgentThreadControls;
}) {
  return createElement(
    AgentThreadControlsContext.Provider,
    { value },
    children,
  );
}

export function useAgentThreadControls(): AgentThreadControls | null {
  return useContext(AgentThreadControlsContext);
}

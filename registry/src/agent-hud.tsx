import {
  useState,
  type FormEvent,
  type ReactNode,
} from "react";

import {
  FloatingDock,
  type FloatingDockExpandProps,
  type FloatingDockPanelProps,
  type FloatingDockRootProps,
  type FloatingDockTriggerProps,
} from "@/registry/sigil/ui/floating-dock";
import {
  isAgentSessionBusy,
  useAgentRuntimeSession,
  useAttention,
  type AgentApprovalPresentation,
  type AgentForkIntent,
  type AgentMessagePart,
  type AgentRuntimeSession,
  type AgentThreadControls,
} from "@sigil/agent";
import {
  getAgentHudApprovalActions,
  getAgentHudPanelDescription,
  getAgentHudStatusLabel,
  getAgentHudTriggerLabel,
  getAgentHudTriggerState,
  shouldClearAgentComposer,
} from "./agent-hud-state.js";

type AgentHudRootProps = FloatingDockRootProps;

function Root(props: AgentHudRootProps) {
  return <FloatingDock.Root {...props} />;
}

interface AgentHudTriggerProps extends Omit<FloatingDockTriggerProps, "children"> {
  children?: ReactNode;
}

function Trigger({ children, ...props }: AgentHudTriggerProps) {
  const session = useAgentRuntimeSession();
  const attention = useAttention();
  const state = getAgentHudTriggerState(session);
  const content = children ?? getAgentHudTriggerLabel(session, attention);

  return (
    <FloatingDock.Trigger
      aria-label={typeof content === "string" ? content : "Open agent"}
      data-agent-state={state}
      {...props}
    >
      {content}
    </FloatingDock.Trigger>
  );
}

interface AgentHudPanelProps extends Omit<
  FloatingDockPanelProps,
  "actions" | "description" | "heading"
> {
  actions?: ReactNode;
  approvals?: readonly AgentApprovalPresentation[];
  forkIntent?: AgentForkIntent;
  navigationTarget?: FloatingDockExpandProps["render"];
  placeholder?: string;
  threadControls?: AgentThreadControls;
}

function Panel({
  actions,
  approvals = [],
  children,
  forkIntent,
  navigationTarget,
  placeholder,
  threadControls,
  ...props
}: AgentHudPanelProps) {
  const session = useAgentRuntimeSession();
  const attention = useAttention();
  const panelActions = (
    <>
      <AgentStatus status={session.status} />
      {actions}
      {navigationTarget ? (
        <FloatingDock.Expand render={navigationTarget} />
      ) : null}
    </>
  );

  return (
    <FloatingDock.Panel
      actions={panelActions}
      description={getAgentHudPanelDescription(attention)}
      heading="Agent HUD"
      {...props}
    >
      {children ?? (
        <AgentHudConversation
          approvals={approvals}
          forkIntent={forkIntent}
          placeholder={placeholder}
          session={session}
          threadControls={threadControls}
        />
      )}
    </FloatingDock.Panel>
  );
}

export function AgentStatus({
  status,
}: {
  readonly status: AgentRuntimeSession["status"];
}) {
  const label = getAgentHudStatusLabel(status);
  return (
    <span aria-label={`Agent ${label}`} data-agent-status={status}>
      {label}
    </span>
  );
}

/**
 * A deliberately small transcript/composer for HUD embedding. Consumers may
 * replace it through AgentHud.Panel children; full visual chat remains a
 * separate owned-source extraction.
 */
export function AgentHudConversation({
  approvals = [],
  forkIntent,
  placeholder = "Ask the agent…",
  session,
  threadControls,
}: {
  readonly approvals?: readonly AgentApprovalPresentation[];
  readonly forkIntent?: AgentForkIntent;
  readonly placeholder?: string;
  readonly session: AgentRuntimeSession;
  readonly threadControls?: AgentThreadControls;
}) {
  const [input, setInput] = useState("");
  const busy = isAgentSessionBusy(session);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const message = input.trim();
    if (!message || busy) return;
    const result = await session.send({ message });
    if (shouldClearAgentComposer(result)) setInput("");
  };

  return (
    <div data-agent-chat="true">
      {threadControls ? (
        <div aria-label="Agent thread controls">
          <select
            aria-label="Active agent session"
            disabled={busy}
            onChange={(event) =>
              void threadControls.selectThread(event.currentTarget.value)
            }
            value={threadControls.activeThreadId}
          >
            {threadControls.threads.map((thread) => (
              <option key={thread.id} value={thread.id}>
                {thread.title}
              </option>
            ))}
          </select>
          <button
            disabled={busy}
            onClick={() => void threadControls.forkActiveThread(forkIntent)}
            type="button"
          >
            Fork session
          </button>
          <button
            disabled={busy}
            onClick={() => void threadControls.createThread()}
            type="button"
          >
            New session
          </button>
        </div>
      ) : null}
      {approvals.length > 0 ? (
        <div aria-label="Agent approvals">
          {approvals.map((approval) => (
            <article key={approval.part.id}>
              <p>{approval.part.name}</p>
              <div>
                {getAgentHudApprovalActions(approval).map((label) => (
                  <button
                    key={label}
                    onClick={() => {
                      if (label === "Allow once") void approval.allowOnce();
                      else if (label === "Always allow")
                        void approval.alwaysAllow?.();
                      else void approval.deny();
                    }}
                    type="button"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </article>
          ))}
        </div>
      ) : null}
      {session.error ? <p role="alert">{session.error.message}</p> : null}
      <div aria-label="Agent conversation">
        {session.data.messages.map((message) => (
          <article data-role={message.role} key={message.id}>
            {message.parts.map((part, index) => (
              <AgentPart
                key={`${message.id}:${part.type}:${index}`}
                part={part}
              />
            ))}
          </article>
        ))}
      </div>
      <form onSubmit={(event) => void submit(event)}>
        <textarea
          aria-label="Agent message"
          disabled={busy}
          onChange={(event) => setInput(event.currentTarget.value)}
          placeholder={placeholder}
          value={input}
        />
        {busy && session.capabilities.stop && session.stop ? (
          <button onClick={session.stop} type="button">
            Stop
          </button>
        ) : (
          <button disabled={!input.trim()} type="submit">
            Send
          </button>
        )}
      </form>
    </div>
  );
}

function AgentPart({ part }: { readonly part: AgentMessagePart }) {
  switch (part.type) {
    case "text":
    case "reasoning":
      return <p>{part.text}</p>;
    case "file":
      return <p>{part.filename ?? part.mediaType}</p>;
    case "tool-call":
      return <p>{`${part.name}: ${part.state}`}</p>;
    case "authorization":
      return <p>{`${part.displayName}: ${part.state}`}</p>;
  }
}

export const AgentHud = { Root, Trigger, Panel };
export type { AgentHudPanelProps, AgentHudRootProps, AgentHudTriggerProps };

import { useMemo, useState, useSyncExternalStore } from "react";
import type { QueryClient } from "@tanstack/react-query";
import {
  AgentRuntimeSessionProvider,
  AgentThreadControlsProvider,
  AttentionProvider,
} from "@sigil/agent";
import { AgentHud } from "@/registry/sigil/ui/agent-hud";
import { Button } from "@/registry/sigil/ui/button";
import { ReferenceAgentHost } from "./runtime";
import { useReferenceIssue } from "./queries";

export function App({ queryClient }: { readonly queryClient: QueryClient }) {
  const [host] = useState(() => new ReferenceAgentHost(queryClient));
  return <ReferenceHost host={host} />;
}

function ReferenceHost({ host }: { readonly host: ReferenceAgentHost }) {
  const snapshot = useSyncExternalStore(
    host.subscribe,
    () => host.getSnapshot(),
    () => host.getSnapshot(),
  );
  const session = useMemo(
    () => host.getRuntimeSession(),
    [snapshot.activeThreadId, snapshot.threads],
  );
  const threadControls = useMemo(
    () => host.getThreadControls(),
    [snapshot.activeThreadId, snapshot.threads],
  );
  const approvals = useMemo(() => host.getApprovals(), [snapshot.threads]);
  const issueQuery = useReferenceIssue(snapshot.issue);
  const issue = issueQuery.data ?? snapshot.issue;

  return (
    <AttentionProvider context={snapshot.attention}>
      <AgentThreadControlsProvider value={threadControls}>
        <AgentRuntimeSessionProvider session={session}>
          <main className="app-shell">
            <section className="workspace">
              <div>
                <p className="eyebrow">TanStack Start + React Query</p>
                <h1>Sigil Agent reference host</h1>
                <p>
                  A minimal host that composes core session contracts, the React
                  Query outcome dispatcher, and the registry Agent HUD.
                </p>
              </div>

              <div className="issue-panel">
                <h2>{issue.title}</h2>
                <dl>
                  <div>
                    <dt>Revision</dt>
                    <dd>{issue.revision}</dd>
                  </div>
                  <div>
                    <dt>Budget</dt>
                    <dd>${issue.budget.toLocaleString()}</dd>
                  </div>
                  <div>
                    <dt>Status</dt>
                    <dd>{issue.status}</dd>
                  </div>
                </dl>
              </div>

              <div className="controls">
                <Button
                  onClick={() => threadControls.createThread()}
                  type="button"
                >
                  New session
                </Button>
                <Button
                  onClick={() =>
                    threadControls.forkActiveThread({
                      sourceThreadId: snapshot.activeThreadId,
                      sourceRevision: issue.revision,
                    })
                  }
                  type="button"
                  variant="secondary"
                >
                  Fork active
                </Button>
                <Button
                  onClick={() => host.reconnect()}
                  type="button"
                  variant="ghost"
                >
                  Reconnect
                </Button>
              </div>

              <section className="session-list" aria-label="Reference sessions">
                {snapshot.threads.map((thread) => (
                  <Button
                    data-active={thread.id === snapshot.activeThreadId}
                    key={thread.id}
                    onClick={() => threadControls.selectThread(thread.id)}
                    type="button"
                    variant={
                      thread.id === snapshot.activeThreadId
                        ? "secondary"
                        : "ghost"
                    }
                  >
                    <span>{thread.title}</span>
                    <small>{thread.status}</small>
                  </Button>
                ))}
              </section>

              <p className="allowance">
                Always allowed tools:{" "}
                {snapshot.alwaysAllowedTools.length > 0
                  ? snapshot.alwaysAllowedTools.join(", ")
                  : "none"}
              </p>
            </section>

            <AgentHud.Root>
              <AgentHud.Trigger />
              <AgentHud.Panel
                approvals={approvals}
                forkIntent={{
                  sourceThreadId: snapshot.activeThreadId,
                  sourceRevision: issue.revision,
                }}
                placeholder="Try: update the budget, then always allow"
                threadControls={threadControls}
              />
            </AgentHud.Root>
          </main>
        </AgentRuntimeSessionProvider>
      </AgentThreadControlsProvider>
    </AttentionProvider>
  );
}

import { ToolRegistry, shape } from "@gonk/tool-registry";
import type { AgentSendInput } from "@niwork/agent";
import { createEveRuntimeSession } from "@niwork/agent-eve";
import {
  createAgentApprovalProvider,
  createAgentMcpBearerHeaders,
  createAgentWebMcpHandler,
  type AgentMcpAuthorizationPolicy,
} from "@niwork/agent-gonk";

const registry = new ToolRegistry({
  security: {
    approvalProvider: createAgentApprovalProvider({
      decide: ({ tier }) => (tier === "write" ? "ask" : "allow"),
    }),
  },
});

registry.register([
  {
    name: "workspace.status",
    description: "Return the visible workspace status.",
    approval: "read",
    input: shape(
      (value): value is { includeDirty: boolean } =>
        typeof value === "object" &&
        value !== null &&
        typeof (value as { includeDirty?: unknown }).includeDirty === "boolean",
      "Expected { includeDirty: boolean }",
      {
        type: "object",
        properties: { includeDirty: { type: "boolean" } },
        required: ["includeDirty"],
        additionalProperties: false,
      },
    ),
    handler: async ({ input }) => ({
      data: {
        ok: true,
        includeDirty: input.includeDirty,
      },
    }),
  },
]);

const authorize: AgentMcpAuthorizationPolicy = ({ principal }) => ({
  outcome: "allow",
  reason: `${principal.id} may use workspace tools`,
});

export function createEmbeddedMcpHandler(apiKey: string) {
  return createAgentWebMcpHandler({
    source: registry,
    serverName: "sigil-agent-example",
    serverVersion: "0.0.0",
    apiKey,
    authorize,
    enableJsonResponse: true,
  });
}

export function withMcpBearer(
  input: AgentSendInput,
  bearer: string,
): AgentSendInput {
  return {
    ...input,
    headers: createAgentMcpBearerHeaders(bearer, input.headers),
  };
}

export const smokeSession = createEveRuntimeSession({
  data: { messages: [] },
  error: null,
  status: "ready",
  execute: async () => ({
    finished: { status: "ready", error: undefined },
    cancelled: false,
  }),
  reset() {},
  stop() {},
});

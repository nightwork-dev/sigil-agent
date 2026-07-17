import type {
  AuthenticatedPrincipal,
  AuthorizationDecision,
  AuthorizationRequest,
} from "@gonk/auth";
import { isAuthenticatedPrincipal } from "@gonk/auth";
import {
  GONK_AUTH_INFO_PRINCIPAL,
  type McpAdapterOptions,
} from "@gonk/tool-registry-mcp";
import {
  createWebMcpHandler,
  type WebMcpHandler,
  type WebMcpHandlerOptions,
} from "@gonk/tool-registry-mcp/http";
import type {
  ApprovalProvider,
  ApprovalRequest,
} from "@gonk/tool-registry/security";

export type AgentToolConsent = "allow" | "ask" | "deny";

export interface AgentToolConsentRequest {
  readonly principalId: string;
  readonly toolName: string;
  readonly tier: string;
  readonly inputDigest?: string;
  readonly target?: string;
}

export type AgentToolConsentPolicy = (
  request: AgentToolConsentRequest,
) => AgentToolConsent | Promise<AgentToolConsent>;

export interface AgentMcpAuthorizationRequest {
  readonly principal: AuthenticatedPrincipal;
  readonly request: AuthorizationRequest;
}

export type AgentMcpAuthorizationPolicy = (
  input: AgentMcpAuthorizationRequest,
) => AuthorizationDecision | Promise<AuthorizationDecision>;

export interface AgentWebMcpHandlerOptions
  extends Omit<
    WebMcpHandlerOptions,
    | "allowInsecure"
    | "allowUnrestrictedTools"
    | "makeAuthContext"
  > {
  /** Application authorization remains distinct from tool consent. */
  readonly authorize: AgentMcpAuthorizationPolicy;
}

/**
 * Bind the same bearer used by the embedded MCP route to an agent runtime's
 * connection headers. Authorization header ambiguity is rejected rather than
 * resolved by header ordering.
 */
export function createAgentMcpBearerHeaders(
  bearer: string,
  headers: Readonly<Record<string, string>> = {},
): Readonly<Record<string, string>> {
  assertBearer(bearer);
  if (
    Object.keys(headers).some(
      (name) => name.toLowerCase() === "authorization",
    )
  ) {
    throw new Error("Agent MCP headers already contain Authorization.");
  }
  return { ...headers, authorization: `Bearer ${bearer}` };
}

/** Build Gonk's canonical per-request authorization context from MCP auth. */
export function createAgentMcpAuthContext({
  authorize,
}: {
  readonly authorize: AgentMcpAuthorizationPolicy;
}): NonNullable<McpAdapterOptions["makeAuthContext"]> {
  return ({ authInfo }) => {
    const principal = authInfo?.extra?.[GONK_AUTH_INFO_PRINCIPAL];
    if (!isAuthenticatedPrincipal(principal)) {
      throw new Error(
        "Agent MCP request is missing its authenticated Gonk principal.",
      );
    }
    return {
      principal,
      authorize: (request) => authorize({ principal, request }),
    };
  };
}

/**
 * Create a framework-mountable Web Request/Response MCP handler. This package
 * deliberately does not own a listener or server lifecycle.
 */
export function createAgentWebMcpHandler(
  options: AgentWebMcpHandlerOptions,
): WebMcpHandler {
  if (!options.apiKey && !options.authenticate) {
    throw new Error(
      "Agent Web MCP requires apiKey or authenticate; insecure mounted routes are not supported.",
    );
  }
  const { authorize, ...handlerOptions } = options;
  return createWebMcpHandler({
    ...handlerOptions,
    makeAuthContext: createAgentMcpAuthContext({ authorize }),
  });
}

export function createAgentApprovalProvider({
  decide,
  requestId = () => crypto.randomUUID(),
}: {
  decide: AgentToolConsentPolicy;
  requestId?: () => string;
}): ApprovalProvider {
  return {
    async decide(request: ApprovalRequest) {
      const consent = await decide({
        principalId: request.principal.id,
        toolName: request.tool.name,
        tier: request.approval.tier,
        inputDigest: request.inputDigest,
        target: request.resource.target,
      });

      if (consent === "allow") {
        return {
          outcome: "approved",
          reason: "The host consent policy approved this tool call.",
        };
      }
      if (consent === "deny") {
        return {
          outcome: "denied",
          reason: "The host consent policy denied this tool call.",
        };
      }
      return {
        outcome: "required",
        reason: "The host requires explicit user approval for this tool call.",
        approvalRequestId: requestId(),
      };
    },
  };
}

function assertBearer(bearer: string): void {
  if (!bearer || /\s|[\u0000-\u001f\u007f]/.test(bearer)) {
    throw new Error(
      "Agent MCP bearer must be a non-empty token without whitespace.",
    );
  }
}

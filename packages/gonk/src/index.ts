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

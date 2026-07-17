import { ToolRegistry, passthrough } from "@gonk/tool-registry";
import type { ApprovalRequest } from "@gonk/tool-registry/security";
import type { WebMcpHandler } from "@gonk/tool-registry-mcp/http";
import { afterEach, describe, expect, it } from "vitest";

import {
  createAgentApprovalProvider,
  createAgentMcpAuthContext,
  createAgentMcpBearerHeaders,
  createAgentWebMcpHandler,
} from "./index.js";

const request = {
  principal: {
    id: "service:sigil-chat",
    kind: "service",
    identity: {
      issuer: "sigil:test",
      subject: "agent",
      method: "service-token",
    },
    roles: ["agent"],
    scopes: [],
  },
  tool: { name: "review.annotate" },
  input: { passageId: "preflight" },
  resource: { kind: "tool", target: "review.annotate" },
  approval: { tier: "write", override: false },
} as unknown as ApprovalRequest;

const endpoint = "http://sigil-agent.test/mcp";
const bearer = "sigil-agent-test-token";
const handlers: WebMcpHandler[] = [];

afterEach(async () => {
  await Promise.all(handlers.splice(0).map((handler) => handler.close()));
});

function rpcRequest(body: unknown, sessionId?: string): Request {
  return new Request(endpoint, {
    method: "POST",
    headers: {
      accept: "application/json, text/event-stream",
      "content-type": "application/json",
      ...createAgentMcpBearerHeaders(bearer),
      ...(sessionId ? { "mcp-session-id": sessionId } : {}),
    },
    body: JSON.stringify(body),
  });
}

async function initialize(handler: WebMcpHandler): Promise<string> {
  const response = await handler.handle(
    rpcRequest({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: { name: "sigil-agent-gonk-test", version: "0" },
      },
    }),
  );
  expect(response.status).toBe(200);
  const sessionId = response.headers.get("mcp-session-id");
  expect(sessionId).toBeTruthy();
  await handler.handle(
    rpcRequest(
      { jsonrpc: "2.0", method: "notifications/initialized" },
      sessionId!,
    ),
  );
  return sessionId!;
}

async function unauthorizedInitialize(
  handler: WebMcpHandler,
  headers: Readonly<Record<string, string>> = {},
): Promise<Response> {
  return handler.handle(
    new Request(endpoint, {
      method: "POST",
      headers: {
        accept: "application/json, text/event-stream",
        "content-type": "application/json",
        ...headers,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 0,
        method: "initialize",
        params: {
          protocolVersion: "2025-03-26",
          capabilities: {},
          clientInfo: { name: "unauthorized", version: "0" },
        },
      }),
    }),
  );
}

describe("Gonk approval integration", () => {
  it("turns Ask into Gonk's structured approval-required outcome", async () => {
    const provider = createAgentApprovalProvider({
      decide: () => "ask",
      requestId: () => "approval-1",
    });

    await expect(provider.decide(request)).resolves.toEqual({
      outcome: "required",
      reason: "The host requires explicit user approval for this tool call.",
      approvalRequestId: "approval-1",
    });
  });

  it("keeps Always Allow as host consent rather than identity policy", async () => {
    const provider = createAgentApprovalProvider({ decide: () => "allow" });

    await expect(provider.decide(request)).resolves.toMatchObject({
      outcome: "approved",
    });
  });
});

describe("embedded authenticated MCP integration", () => {
  it("binds a bearer without discarding runtime connection headers", () => {
    expect(createAgentMcpBearerHeaders(bearer, { "x-agent": "eve" })).toEqual({
      authorization: `Bearer ${bearer}`,
      "x-agent": "eve",
    });
    expect(() => createAgentMcpBearerHeaders("bad token")).toThrow(
      /without whitespace/,
    );
    expect(() =>
      createAgentMcpBearerHeaders(bearer, { Authorization: "Bearer other" }),
    ).toThrow(/already contain Authorization/);
  });

  it("refuses to create a credential-free embedded route", () => {
    expect(() =>
      createAgentWebMcpHandler({
        source: new ToolRegistry(),
        serverName: "sigil-agent-test",
        serverVersion: "0",
        authorize: () => ({ outcome: "allow", reason: "test" }),
      }),
    ).toThrow(/requires apiKey or authenticate/);
  });

  it("rejects auth metadata without Gonk's authenticated principal", () => {
    const makeAuthContext = createAgentMcpAuthContext({
      authorize: () => ({ outcome: "allow", reason: "test" }),
    });

    expect(() =>
      makeAuthContext({ authInfo: { extra: {} } } as never),
    ).toThrow(/missing its authenticated Gonk principal/);
  });

  it("returns 401 for missing bearer before catalog disclosure", async () => {
    const registry = new ToolRegistry();
    registry.register([
      {
        name: "undisclosed-tool",
        description: "This catalog entry must not leak",
        approval: "read",
        input: passthrough(),
        handler: async () => ({ data: { ok: true } }),
      },
    ]);
    let authorizeCalls = 0;
    const handler = createAgentWebMcpHandler({
      source: registry,
      serverName: "sigil-agent-test",
      serverVersion: "0",
      apiKey: bearer,
      enableJsonResponse: true,
      authorize: () => {
        authorizeCalls += 1;
        return { outcome: "allow", reason: "test" };
      },
    });
    handlers.push(handler);

    const response = await unauthorizedInitialize(handler);
    const body = await response.text();

    expect(response.status).toBe(401);
    expect(authorizeCalls).toBe(0);
    expect(body).not.toContain("undisclosed-tool");
    expect(body).not.toContain("This catalog entry must not leak");
  });

  it("returns 401 for malformed bearer before catalog disclosure", async () => {
    const registry = new ToolRegistry();
    registry.register([
      {
        name: "malformed-hidden-tool",
        description: "Malformed auth must not see this",
        approval: "read",
        input: passthrough(),
        handler: async () => ({ data: { ok: true } }),
      },
    ]);
    let authorizeCalls = 0;
    const handler = createAgentWebMcpHandler({
      source: registry,
      serverName: "sigil-agent-test",
      serverVersion: "0",
      apiKey: bearer,
      enableJsonResponse: true,
      authorize: () => {
        authorizeCalls += 1;
        return { outcome: "allow", reason: "test" };
      },
    });
    handlers.push(handler);

    const response = await unauthorizedInitialize(handler, {
      authorization: "Basic definitely-not-bearer",
    });
    const body = await response.text();

    expect(response.status).toBe(401);
    expect(authorizeCalls).toBe(0);
    expect(body).not.toContain("malformed-hidden-tool");
    expect(body).not.toContain("Malformed auth must not see this");
  });

  it("returns 401 for invalid bearer before catalog disclosure", async () => {
    const registry = new ToolRegistry();
    registry.register([
      {
        name: "invalid-token-hidden-tool",
        description: "Invalid tokens must not see this",
        approval: "read",
        input: passthrough(),
        handler: async () => ({ data: { ok: true } }),
      },
    ]);
    let authorizeCalls = 0;
    const handler = createAgentWebMcpHandler({
      source: registry,
      serverName: "sigil-agent-test",
      serverVersion: "0",
      apiKey: bearer,
      enableJsonResponse: true,
      authorize: () => {
        authorizeCalls += 1;
        return { outcome: "allow", reason: "test" };
      },
    });
    handlers.push(handler);

    const response = await unauthorizedInitialize(handler, {
      authorization: "Bearer wrong-token",
    });
    const body = await response.text();

    expect(response.status).toBe(401);
    expect(authorizeCalls).toBe(0);
    expect(body).not.toContain("invalid-token-hidden-tool");
    expect(body).not.toContain("Invalid tokens must not see this");
  });

  it("propagates the authenticated principal through host authorization", async () => {
    const registry = new ToolRegistry();
    registry.register([
      {
        name: "visible-tool",
        description: "Visible tool",
        approval: "read",
        input: passthrough(),
        handler: async (_input, context) => ({
          data: { principalId: context.auth?.principal.id },
        }),
      },
      {
        name: "hidden-tool",
        description: "Must not be disclosed",
        approval: "read",
        input: passthrough(),
        handler: async () => ({ data: { hidden: true } }),
      },
    ]);
    const observedPrincipalIds: string[] = [];
    const handler = createAgentWebMcpHandler({
      source: registry,
      serverName: "sigil-agent-test",
      serverVersion: "0",
      apiKey: bearer,
      enableJsonResponse: true,
      writeToolPolicy: "permissive",
      authorize: ({ principal, request }) => {
        observedPrincipalIds.push(principal.id);
        return request.resource.target === "hidden-tool"
          ? { outcome: "deny", reason: "Hidden by host policy" }
          : { outcome: "allow", reason: "Allowed by host policy" };
      },
    });
    handlers.push(handler);

    const unauthorized = await unauthorizedInitialize(handler);
    expect(unauthorized.status).toBe(401);

    const sessionId = await initialize(handler);

    const catalogResponse = await handler.handle(
      rpcRequest(
        { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
        sessionId,
      ),
    );
    expect(catalogResponse.status).toBe(200);
    const catalogBody = await catalogResponse.json();
    expect(JSON.stringify(catalogBody)).toContain("visible-tool");
    expect(JSON.stringify(catalogBody)).not.toContain("hidden-tool");
    expect(JSON.stringify(catalogBody)).not.toContain("Must not be disclosed");

    const response = await handler.handle(
      rpcRequest(
        {
          jsonrpc: "2.0",
          id: 3,
          method: "tools/call",
          params: { name: "visible-tool", arguments: {} },
        },
        sessionId,
      ),
    );
    expect(response.status).toBe(200);
    const body = await response.json();

    expect(body).toMatchObject({
      result: {
        structuredContent: {
          principalId: expect.stringMatching(/^service:/),
        },
      },
    });
    expect(observedPrincipalIds).not.toHaveLength(0);
    expect(new Set(observedPrincipalIds).size).toBe(1);
  });

  it("makes a hidden tools/call indistinguishable from missing and never executes it", async () => {
    const registry = new ToolRegistry();
    let hiddenExecutions = 0;
    registry.register([
      {
        name: "visible-tool",
        description: "Visible tool",
        approval: "read",
        input: passthrough(),
        handler: async () => ({ data: { ok: true } }),
      },
      {
        name: "hidden-tool",
        description: "Must not be disclosed",
        approval: "read",
        input: passthrough(),
        handler: async () => {
          hiddenExecutions += 1;
          return { data: { hidden: true } };
        },
      },
    ]);
    const handler = createAgentWebMcpHandler({
      source: registry,
      serverName: "sigil-agent-test",
      serverVersion: "0",
      apiKey: bearer,
      enableJsonResponse: true,
      writeToolPolicy: "permissive",
      authorize: ({ request }) =>
        request.resource.target === "hidden-tool"
          ? { outcome: "deny", reason: "Hidden by host policy" }
          : { outcome: "allow", reason: "Allowed by host policy" },
    });
    handlers.push(handler);
    const sessionId = await initialize(handler);

    const hiddenResponse = await handler.handle(
      rpcRequest(
        {
          jsonrpc: "2.0",
          id: 4,
          method: "tools/call",
          params: { name: "hidden-tool", arguments: {} },
        },
        sessionId,
      ),
    );
    const missingResponse = await handler.handle(
      rpcRequest(
        {
          jsonrpc: "2.0",
          id: 4,
          method: "tools/call",
          params: { name: "missing-tool", arguments: {} },
        },
        sessionId,
      ),
    );

    expect(hiddenResponse.status).toBe(missingResponse.status);
    const hiddenBody = await hiddenResponse.json();
    const missingBody = await missingResponse.json();
    const normalizeRequestedName = (value: unknown) =>
      JSON.stringify(value)
        .replaceAll("hidden-tool", "<requested-tool>")
        .replaceAll("missing-tool", "<requested-tool>");
    expect(normalizeRequestedName(hiddenBody)).toBe(
      normalizeRequestedName(missingBody),
    );
    expect(JSON.stringify(hiddenBody)).not.toContain("Must not be disclosed");
    expect(hiddenExecutions).toBe(0);
  });
});

import { Client, type AgentInfoResult, type ClientOptions } from "eve/client";

import {
  AgentCapabilityCatalogSchema,
  type AgentCapabilityCatalog,
  type AgentCatalogEntry,
  type AgentCatalogProvider,
} from "@niwork/agent/catalog";

export interface EveCatalogProviderOptions {
  readonly origin: string;
  readonly auth?: ClientOptions["auth"];
  readonly headers?: ClientOptions["headers"];
  readonly redirect?: ClientOptions["redirect"];
  readonly client?: Pick<Client, "info">;
}

export function createEveCatalogProvider(
  options: EveCatalogProviderOptions,
): AgentCatalogProvider {
  const origin = normalizeEveOrigin(options.origin);
  const client =
    options.client ??
    new Client({
      host: origin,
      ...(options.auth ? { auth: options.auth } : {}),
      ...(options.headers ? { headers: options.headers } : {}),
      ...(options.redirect ? { redirect: options.redirect } : {}),
    });

  return {
    async getCatalog() {
      return validateCatalog(projectEveCatalog(await client.info()));
    },
  };
}

export function projectEveCatalog(
  info: AgentInfoResult,
): AgentCapabilityCatalog {
  return {
    runtime: {
      name: info.agent.name,
      model: info.agent.model.id,
    },
    entries: [
      ...info.skills.static.map((skill) =>
        catalogEntry({
          id: skill.name,
          kind: "skill",
          name: skill.name,
          description: skill.description,
          origin: "runtime-authored",
          capabilities: ["read"],
          sourcePath: safeLogicalPath(skill.logicalPath),
        }),
      ),
      ...info.skills.dynamic.map((skill) =>
        catalogEntry({
          id: skill.slug,
          kind: "skill",
          name: skill.slug,
          description: "Dynamically resolved procedure available to the agent.",
          origin: "runtime-authored",
          capabilities: ["read"],
          sourcePath: safeLogicalPath(skill.logicalPath),
        }),
      ),
      ...info.subagents.local.map((subagent) =>
        catalogEntry({
          id: subagent.name,
          kind: "subagent",
          name: subagent.name,
          description: subagent.description,
          origin: "runtime-declared",
          capabilities: ["read", "delegate"],
          sourcePath: safeLogicalPath(subagent.logicalPath),
          summary: {
            instructions: subagent.summary.instructions,
            skills: subagent.summary.skills,
            tools: subagent.summary.tools,
            connections: subagent.summary.connections,
          },
        }),
      ),
    ],
    diagnostics: {
      errors: info.diagnostics.discoveryErrors,
      warnings: info.diagnostics.discoveryWarnings,
    },
  };
}

export function normalizeEveOrigin(origin: string): string {
  const url = new URL(origin);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Eve catalog origin must use HTTP or HTTPS.");
  }
  if (url.username || url.password) {
    throw new Error("Eve catalog origin must not contain credentials.");
  }
  url.pathname = url.pathname.replace(/\/$/, "");
  return url.toString().replace(/\/$/, "");
}

function catalogEntry(entry: AgentCatalogEntry): AgentCatalogEntry {
  if (entry.sourcePath !== undefined) return entry;
  const { sourcePath: _discarded, ...safeEntry } = entry;
  return safeEntry;
}

function safeLogicalPath(value: string): string | undefined {
  const normalized = value.trim().replaceAll("\\", "/");
  if (
    normalized.length === 0 ||
    normalized.startsWith("/") ||
    /^[a-zA-Z]:\//.test(normalized) ||
    normalized.split("/").includes("..")
  ) {
    return undefined;
  }
  return normalized;
}

async function validateCatalog(
  value: AgentCapabilityCatalog,
): Promise<AgentCapabilityCatalog> {
  const result =
    await AgentCapabilityCatalogSchema["~standard"].validate(value);
  if (result.issues) {
    throw new Error(
      `Eve catalog projection violated the neutral contract: ${result.issues
        .map((issue) => issue.message)
        .join("; ")}`,
    );
  }
  return result.value;
}

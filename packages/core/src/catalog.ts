import type { StandardSchemaV1 } from "@standard-schema/spec";

export type AgentCatalogEntryKind = "skill" | "subagent";
export type AgentCatalogOrigin =
  | "runtime-authored"
  | "runtime-declared"
  | "managed";
export type AgentCatalogCapability = "read" | "delegate" | "manage";

export interface AgentCatalogEntry {
  readonly id: string;
  readonly kind: AgentCatalogEntryKind;
  readonly name: string;
  readonly description: string;
  readonly origin: AgentCatalogOrigin;
  readonly capabilities: readonly AgentCatalogCapability[];
  readonly sourcePath?: string;
  readonly summary?: {
    readonly instructions: boolean;
    readonly skills: number;
    readonly tools: number;
    readonly connections: number;
  };
}

export interface AgentCapabilityCatalog {
  readonly runtime: {
    readonly name: string;
    readonly model?: string;
  };
  readonly entries: readonly AgentCatalogEntry[];
  readonly diagnostics: {
    readonly errors: number;
    readonly warnings: number;
  };
}

export interface AgentCatalogProvider {
  getCatalog(): Promise<AgentCapabilityCatalog>;
}

const kinds = new Set(["skill", "subagent"]);
const origins = new Set(["runtime-authored", "runtime-declared", "managed"]);
const capabilities = new Set(["read", "delegate", "manage"]);

export const AgentCapabilityCatalogSchema: StandardSchemaV1<
  unknown,
  AgentCapabilityCatalog
> = {
  "~standard": {
    version: 1,
    vendor: "sigil-agent",
    validate(value) {
      const issues: StandardSchemaV1.Issue[] = [];
      if (!isRecord(value)) {
        return {
          issues: [{ message: "Expected an agent capability catalog" }],
        };
      }
      if (!isRecord(value.runtime) || typeof value.runtime.name !== "string")
        issues.push({
          message: "Expected runtime identity",
          path: ["runtime"],
        });
      else if (
        value.runtime.model !== undefined &&
        typeof value.runtime.model !== "string"
      )
        issues.push({
          message: "Expected a model id",
          path: ["runtime", "model"],
        });
      if (!Array.isArray(value.entries))
        issues.push({ message: "Expected catalog entries", path: ["entries"] });
      else
        value.entries.forEach((entry, index) => {
          if (!isCatalogEntry(entry))
            issues.push({
              message: "Expected a valid catalog entry",
              path: ["entries", index],
            });
        });
      if (
        !isRecord(value.diagnostics) ||
        !isCount(value.diagnostics.errors) ||
        !isCount(value.diagnostics.warnings)
      )
        issues.push({
          message: "Expected catalog diagnostics",
          path: ["diagnostics"],
        });
      if (!hasOnlyKeys(value, CATALOG_KEYS))
        issues.push({ message: "Unexpected catalog field" });
      if (isRecord(value.runtime) && !hasOnlyKeys(value.runtime, RUNTIME_KEYS))
        issues.push({
          message: "Unexpected runtime field",
          path: ["runtime"],
        });
      if (
        isRecord(value.diagnostics) &&
        !hasOnlyKeys(value.diagnostics, DIAGNOSTIC_KEYS)
      )
        issues.push({
          message: "Unexpected diagnostics field",
          path: ["diagnostics"],
        });
      return issues.length > 0
        ? { issues }
        : { value: value as unknown as AgentCapabilityCatalog };
    },
  },
};

function isCatalogEntry(value: unknown): boolean {
  return (
    isRecord(value) &&
    hasOnlyKeys(value, ENTRY_KEYS) &&
    typeof value.id === "string" &&
    typeof value.kind === "string" &&
    kinds.has(value.kind) &&
    typeof value.name === "string" &&
    typeof value.description === "string" &&
    typeof value.origin === "string" &&
    origins.has(value.origin) &&
    Array.isArray(value.capabilities) &&
    value.capabilities.every(
      (capability) =>
        typeof capability === "string" && capabilities.has(capability),
    ) &&
    (value.sourcePath === undefined || isSafeLogicalPath(value.sourcePath)) &&
    (value.summary === undefined ||
      (isRecord(value.summary) &&
        hasOnlyKeys(value.summary, SUMMARY_KEYS) &&
        typeof value.summary.instructions === "boolean" &&
        isCount(value.summary.skills) &&
        isCount(value.summary.tools) &&
        isCount(value.summary.connections)))
  );
}

const CATALOG_KEYS = new Set(["runtime", "entries", "diagnostics"]);
const RUNTIME_KEYS = new Set(["name", "model"]);
const DIAGNOSTIC_KEYS = new Set(["errors", "warnings"]);
const ENTRY_KEYS = new Set([
  "id",
  "kind",
  "name",
  "description",
  "origin",
  "capabilities",
  "sourcePath",
  "summary",
]);
const SUMMARY_KEYS = new Set([
  "instructions",
  "skills",
  "tools",
  "connections",
]);

function isSafeLogicalPath(value: unknown): boolean {
  if (typeof value !== "string" || value.length === 0) return false;
  const normalized = value.replaceAll("\\", "/");
  return (
    normalized === value &&
    !normalized.startsWith("/") &&
    !/^[a-zA-Z]:\//.test(normalized) &&
    !normalized.split("/").some((segment) => segment === "..")
  );
}

function hasOnlyKeys(
  value: Record<string, unknown>,
  allowed: ReadonlySet<string>,
): boolean {
  return Object.keys(value).every((key) => allowed.has(key));
}

function isCount(value: unknown): boolean {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

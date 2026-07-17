#!/usr/bin/env node

import fs from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const packageRoot = path.resolve(__dirname, "..");

const registry = readJson("registry.json");
const packageJson = readJson("package.json");
const agentHudSource = readText("src/agent-hud.tsx");
const stateSource = readText("src/agent-hud-state.ts");

const item = registry.items.find((candidate) => candidate.name === "agent-hud");
assert(item, "registry.json must define an agent-hud item");
assert(
  item.registryDependencies.includes("@sigil/floating-dock"),
  "agent-hud must declare @sigil/floating-dock as a registry dependency",
);
assert(
  item.registryDependencies.includes("@sigil/button"),
  "agent-hud must declare @sigil/button as a registry dependency",
);
assert(
  item.registryDependencies.includes("@sigil/select") &&
    item.registryDependencies.includes("@sigil/textarea"),
  "agent-hud must declare Sigil form controls as registry dependencies",
);
assert(
  !Object.hasOwn(packageJson.dependencies ?? {}, "@workspace/ui") &&
    !Object.hasOwn(packageJson.devDependencies ?? {}, "@workspace/ui"),
  "registry package must not depend on sibling @workspace/ui",
);
assert(
  !fs.existsSync(path.join(packageRoot, "src/floating-dock-contract.d.ts")),
  "registry package must not carry a local FloatingDock declaration shim",
);
assert(
  agentHudSource.includes('from "@/registry/sigil/ui/floating-dock"'),
  "AgentHud must import FloatingDock from the installed Sigil registry path",
);
assert(
  agentHudSource.includes('from "@/registry/sigil/ui/button"') &&
    agentHudSource.includes('from "@/registry/sigil/ui/select"') &&
    agentHudSource.includes('from "@/registry/sigil/ui/textarea"') &&
    agentHudSource.includes('from "@/registry/sigil/lib/agent-hud-state"'),
  "AgentHud imports must match their installed registry targets",
);
assert(
  !agentHudSource.includes("@workspace/ui/components/floating-dock"),
  "AgentHud must not import FloatingDock from a workspace-only path",
);
assert(
  agentHudSource.includes("<FloatingDock.Root") &&
    agentHudSource.includes("<FloatingDock.Trigger") &&
    agentHudSource.includes("<FloatingDock.Panel") &&
    agentHudSource.includes("<FloatingDock.Expand"),
  "AgentHud must compose through FloatingDock Root/Trigger/Panel/Expand",
);
assert(
  agentHudSource.includes("AgentApprovalPresentation") &&
    agentHudSource.includes("alwaysAllow") &&
    agentHudSource.includes("allowOnce") &&
    agentHudSource.includes("deny"),
  "AgentHud must expose approval actions including always allow",
);
assert(
  agentHudSource.includes("forkActiveThread(forkIntent)"),
  "AgentHud must pass fork intent through thread controls",
);
assert(
  stateSource.includes("getAgentHudTriggerLabel") &&
    stateSource.includes("getAgentHudPanelDescription") &&
    stateSource.includes("getAgentHudApprovalActions") &&
    stateSource.includes("getAgentHudForkIntent"),
  "AgentHud state helpers must cover the neutral presentation seam",
);
assert(
  item.files.some(
    (file) =>
      file.path === "src/agent-hud.tsx" &&
      file.type === "registry:ui" &&
      file.target === "@ui/agent-hud.tsx",
  ),
  "registry item must install AgentHud as a UI source file",
);
assert(
  item.files.some(
    (file) =>
      file.path === "src/agent-hud-state.ts" &&
      file.type === "registry:lib" &&
      file.target === "@lib/agent-hud-state.ts",
  ),
  "registry item must install AgentHud state helpers as a lib source file",
);

runInstalledTypecheckSmoke();

console.log("registry contract smoke passed");

function readJson(relativePath) {
  return JSON.parse(readText(relativePath));
}

function readText(relativePath) {
  return fs.readFileSync(path.join(packageRoot, relativePath), "utf8");
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function runInstalledTypecheckSmoke() {
  const smokeRoot = path.join(packageRoot, ".tmp/installed-contract");
  fs.rmSync(smokeRoot, { recursive: true, force: true });
  fs.mkdirSync(path.join(smokeRoot, "stubs"), { recursive: true });
  fs.mkdirSync(path.join(smokeRoot, "registry/sigil/ui"), { recursive: true });
  fs.mkdirSync(path.join(smokeRoot, "registry/sigil/lib"), { recursive: true });
  fs.copyFileSync(
    path.join(packageRoot, "src/agent-hud.tsx"),
    path.join(smokeRoot, "registry/sigil/ui/agent-hud.tsx"),
  );
  fs.copyFileSync(
    path.join(packageRoot, "src/agent-hud-state.ts"),
    path.join(smokeRoot, "registry/sigil/lib/agent-hud-state.ts"),
  );
  fs.writeFileSync(
    path.join(smokeRoot, "stubs/floating-dock.tsx"),
    `import type { ComponentProps, ReactElement, ReactNode } from "react";

export interface FloatingDockRootProps extends ComponentProps<"div"> {
  defaultDetached?: boolean;
  defaultExpanded?: boolean;
  defaultOpen?: boolean;
  detached?: boolean;
  expanded?: boolean;
  onDetachedChange?: (detached: boolean) => void;
  onExpandedChange?: (expanded: boolean) => void;
  onOpenChange?: (open: boolean) => void;
  open?: boolean;
  panelId?: string;
  portal?: boolean;
  portalContainer?: Element | DocumentFragment | null;
}

export type FloatingDockTriggerProps = ComponentProps<"button">;
export interface FloatingDockPanelProps extends ComponentProps<"section"> {
  actions?: ReactNode;
  description?: ReactNode;
  heading?: ReactNode;
}
export interface FloatingDockExpandProps extends ComponentProps<"button"> {
  render?: ComponentProps<"button">["children"];
}

export const FloatingDock: {
  Root(props: FloatingDockRootProps): ReactElement;
  Trigger(props: FloatingDockTriggerProps): ReactElement | null;
  Panel(props: FloatingDockPanelProps): ReactElement | null;
  Expand(props: FloatingDockExpandProps): ReactElement;
};
`,
    "utf8",
  );
  fs.writeFileSync(
    path.join(smokeRoot, "stubs/button.tsx"),
    `import type { ComponentProps, ReactElement } from "react";

export interface ButtonProps extends ComponentProps<"button"> {
  size?: "sm";
  variant?: "default" | "ghost" | "secondary";
}
export function Button(props: ButtonProps): ReactElement;
`,
    "utf8",
  );
  fs.writeFileSync(
    path.join(smokeRoot, "stubs/select.tsx"),
    `import type { ReactElement, ReactNode } from "react";

export function Select(props: { children?: ReactNode; disabled?: boolean; onValueChange?: (value: string | null) => void; value?: string }): ReactElement;
export function SelectContent(props: { children?: ReactNode }): ReactElement;
export function SelectItem(props: { children?: ReactNode; value: string }): ReactElement;
export function SelectTrigger(props: { "aria-label"?: string; children?: ReactNode; size?: "sm" }): ReactElement;
export function SelectValue(): ReactElement;
`,
    "utf8",
  );
  fs.writeFileSync(
    path.join(smokeRoot, "stubs/textarea.tsx"),
    `import type { ComponentProps, ReactElement } from "react";

export function Textarea(props: ComponentProps<"textarea">): ReactElement;
`,
    "utf8",
  );
  fs.writeFileSync(
    path.join(smokeRoot, "tsconfig.json"),
    JSON.stringify(
      {
        extends: "../../tsconfig.json",
        compilerOptions: {
          baseUrl: ".",
          jsx: "react-jsx",
          noEmit: true,
          paths: {
            "@/registry/sigil/lib/agent-hud-state": [
              "registry/sigil/lib/agent-hud-state.ts",
            ],
            "@/registry/sigil/ui/button": ["stubs/button.tsx"],
            "@/registry/sigil/ui/floating-dock": ["stubs/floating-dock.tsx"],
            "@/registry/sigil/ui/select": ["stubs/select.tsx"],
            "@/registry/sigil/ui/textarea": ["stubs/textarea.tsx"],
            "@niwork/agent": ["../../../packages/core/src/index.ts"],
          },
        },
        files: ["registry/sigil/ui/agent-hud.tsx"],
      },
      null,
      2,
    ),
    "utf8",
  );
  try {
    execFileSync("pnpm", ["exec", "tsc", "-p", "tsconfig.json"], {
      cwd: smokeRoot,
      stdio: "pipe",
    });
  } catch (error) {
    process.stderr.write(error.stdout?.toString() ?? "");
    process.stderr.write(error.stderr?.toString() ?? "");
    throw error;
  } finally {
    fs.rmSync(smokeRoot, { recursive: true, force: true });
  }
}

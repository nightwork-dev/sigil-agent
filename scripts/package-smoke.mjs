#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const scratch = fs.mkdtempSync(path.join(tmpdir(), "sigil-agent-package-smoke-"));
const tarballDir = path.join(scratch, "tarballs");
const consumer = path.join(scratch, "consumer");

const packages = [
  {
    name: "@niwork/agent",
    dir: "packages/core",
    entries: [
      ".",
      "./attention",
      "./attention-telemetry",
      "./catalog",
      "./conformance",
      "./context-draft",
      "./context-privacy",
      "./contracts",
      "./outcomes",
      "./session",
      "./thread-controls",
    ],
  },
  {
    name: "@niwork/agent-eve",
    dir: "packages/eve",
    entries: [".", "./catalog", "./session"],
  },
  {
    name: "@niwork/agent-react-query",
    dir: "packages/react-query",
    entries: ["."],
  },
  {
    name: "@niwork/agent-gonk",
    dir: "packages/gonk",
    entries: ["."],
  },
];

fs.mkdirSync(tarballDir, { recursive: true });

run("pnpm", ["build"], root);

const tarballs = new Map();
for (const pkg of packages) {
  const output = run(
    "pnpm",
    ["pack", "--pack-destination", tarballDir, "--json"],
    path.join(root, pkg.dir),
  );
  const parsed = JSON.parse(output);
  const packed = Array.isArray(parsed) ? parsed[0] : parsed;
  const tarball = path.resolve(path.join(root, pkg.dir), packed.filename);
  tarballs.set(pkg.name, tarball);
  assertTarballShape(pkg, tarball);
}

fs.mkdirSync(consumer, { recursive: true });
fs.writeFileSync(
  path.join(consumer, "package.json"),
  `${JSON.stringify(
    {
      name: "sigil-agent-clean-consumer-smoke",
      private: true,
      type: "module",
      scripts: { typecheck: "tsc --noEmit" },
      dependencies: Object.fromEntries(
        packages.map((pkg) => [pkg.name, `file:${tarballs.get(pkg.name)}`]),
      ),
      devDependencies: {
        "@tanstack/react-query": "^5.0.0",
        "@types/react": "^19.0.0",
        react: "^19.0.0",
        typescript: "^5.9.0",
      },
    },
    null,
    2,
  )}\n`,
);
fs.writeFileSync(
  path.join(consumer, "tsconfig.json"),
  `${JSON.stringify(
    {
      compilerOptions: {
        strict: true,
        target: "ES2022",
        module: "NodeNext",
        moduleResolution: "NodeNext",
        jsx: "react-jsx",
        skipLibCheck: true,
        noEmit: true,
      },
      files: ["src/imports.tsx"],
    },
    null,
    2,
  )}\n`,
);
fs.mkdirSync(path.join(consumer, "src"), { recursive: true });
fs.writeFileSync(path.join(consumer, "src/imports.tsx"), importSmokeSource());

run("pnpm", ["install", "--ignore-scripts"], consumer);
run("pnpm", ["typecheck"], consumer);

console.log("package tarball smoke passed");

function assertTarballShape(pkg, tarball) {
  const listing = run("tar", ["-tf", tarball], root)
    .trim()
    .split("\n")
    .filter(Boolean);
  const has = (entry) => listing.includes(`package/${entry}`);
  const hasPrefix = (prefix) =>
    listing.some((entry) => entry.startsWith(`package/${prefix}`));

  assert(has("package.json"), `${pkg.name} tarball needs package.json`);
  assert(has("README.md"), `${pkg.name} tarball needs README.md`);
  assert(has("dist/index.js"), `${pkg.name} tarball needs dist/index.js`);
  assert(has("dist/index.d.ts"), `${pkg.name} tarball needs dist/index.d.ts`);
  assert(
    has("dist/index.js.map") && has("dist/index.d.ts.map"),
    `${pkg.name} tarball needs runtime and declaration sourcemaps`,
  );
  assert(!hasPrefix("src/"), `${pkg.name} tarball must not publish src/`);
  assert(
    listing.every((entry) => !entry.includes(".test.")),
    `${pkg.name} tarball must not publish tests`,
  );
}

function importSmokeSource() {
  const imports = packages.flatMap((pkg) =>
    pkg.entries.map((entry, index) => {
      const specifier = entry === "." ? pkg.name : `${pkg.name}/${entry.slice(2)}`;
      return `import * as ${identifier(pkg.name, index)} from "${specifier}";`;
    }),
  );
  return `${imports.join("\n")}
import type { AgentRuntimeSession } from "@niwork/agent";
import { AgentRuntimeSessionProvider } from "@niwork/agent/session";
import { createEveRuntimeSession } from "@niwork/agent-eve";
import { createAgentMcpBearerHeaders } from "@niwork/agent-gonk";
import { createReactQueryOutcomeDispatcher } from "@niwork/agent-react-query";
import { QueryClient } from "@tanstack/react-query";

const source = {
  data: { messages: [] },
  error: null,
  status: "ready" as const,
  execute: async () => ({ finished: { status: "ready" as const, error: undefined }, cancelled: false }),
  reset() {},
  stop() {},
};

const session: AgentRuntimeSession = createEveRuntimeSession(source);
const headers = createAgentMcpBearerHeaders("package-smoke-token");
const dispatcher = createReactQueryOutcomeDispatcher({
  queryClient: new QueryClient(),
  handlers: [],
  duplicateKindPolicy: "reject",
  unhandledOutcomePolicy: "ignore",
});
const element = <AgentRuntimeSessionProvider session={session}>ok</AgentRuntimeSessionProvider>;

void headers;
void dispatcher;
void element;
`;
}

function identifier(packageName, index) {
  return packageName
    .replace("@", "pkg_")
    .replace(/[^a-zA-Z0-9_]/g, "_")
    .concat("_", String(index));
}

function run(command, args, cwd) {
  try {
    return execFileSync(command, args, { cwd, encoding: "utf8", stdio: "pipe" });
  } catch (error) {
    process.stderr.write(error.stdout?.toString() ?? "");
    process.stderr.write(error.stderr?.toString() ?? "");
    throw error;
  }
}

function rm(target) {
  fs.rmSync(target, { recursive: true, force: true });
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

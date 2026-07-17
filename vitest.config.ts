import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { defineConfig } from "vitest/config";

const root = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: [
      source("@niwork/agent/attention-telemetry", "packages/core/src/attention-telemetry.ts"),
      source("@niwork/agent/context-draft", "packages/core/src/context-draft.ts"),
      source("@niwork/agent/context-privacy", "packages/core/src/context-privacy.ts"),
      source("@niwork/agent/thread-controls", "packages/core/src/thread-controls.tsx"),
      source("@niwork/agent/conformance", "packages/core/src/conformance.ts"),
      source("@niwork/agent/attention", "packages/core/src/attention.tsx"),
      source("@niwork/agent/contracts", "packages/core/src/contracts.ts"),
      source("@niwork/agent/outcomes", "packages/core/src/outcomes.ts"),
      source("@niwork/agent/session", "packages/core/src/session.tsx"),
      source("@niwork/agent/catalog", "packages/core/src/catalog.ts"),
      source("@niwork/agent", "packages/core/src/index.ts"),
      source("@niwork/agent-eve/catalog", "packages/eve/src/catalog.ts"),
      source("@niwork/agent-eve/session", "packages/eve/src/session.ts"),
      source("@niwork/agent-eve", "packages/eve/src/index.ts"),
      source("@niwork/agent-gonk", "packages/gonk/src/index.ts"),
      source("@niwork/agent-react-query", "packages/react-query/src/index.ts"),
    ],
  },
});

function source(find: string, relativePath: string) {
  return { find, replacement: join(root, relativePath) };
}

// Route: /
// Tree:
//   examples/tanstack/src/routes/__root.tsx — HTML shell and QueryClientProvider
//   examples/tanstack/src/routes/index.tsx  — THIS FILE
// Content: App — reference agent workspace and floating Agent HUD

import { createFileRoute } from "@tanstack/react-router";

import { App } from "../App";

export const Route = createFileRoute("/")({ component: ReferenceHostRoute });

function ReferenceHostRoute() {
  const { queryClient } = Route.useRouteContext();
  return <App queryClient={queryClient} />;
}

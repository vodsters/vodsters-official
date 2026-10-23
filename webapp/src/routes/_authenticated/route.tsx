import { createFileRoute, Outlet } from "@tanstack/react-router";
import { requireAuthenticatedRoute } from "@/lib/require-authenticated-route";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: requireAuthenticatedRoute,
  component: () => <Outlet />,
});

import { Outlet, createFileRoute } from '@tanstack/react-router'

// Public area: sign-in and shared view-only links. No session required.
export const Route = createFileRoute('/_unauthorized')({
  component: () => (
    <div className="min-h-dvh bg-background">
      <Outlet />
    </div>
  ),
})

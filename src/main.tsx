import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider, createRouter } from '@tanstack/react-router'
import { routeTree } from './routeTree.gen'
import { queryClient } from './lib/query-client'
import { applyTheme, useUi } from './stores/ui.store'
import { RouteError, RouteNotFound, PagePending } from './components/route-states'
import './index.css'

const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPreload: 'intent', // hovering a link prefetches its loader data
  defaultPreloadStaleTime: 0, // let TanStack Query decide freshness
  defaultPendingComponent: PagePending,
  defaultPendingMs: 150, // show skeletons quickly instead of a blank pause
  defaultPendingMinMs: 300, // …and keep them long enough not to flash
  defaultErrorComponent: RouteError,
  defaultNotFoundComponent: RouteNotFound,
  scrollRestoration: true,
})

declare module '@tanstack/react-router' {
  interface Register { router: typeof router }
}

applyTheme(useUi.getState().theme)
useUi.subscribe((s) => applyTheme(s.theme))
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme(useUi.getState().theme))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
)

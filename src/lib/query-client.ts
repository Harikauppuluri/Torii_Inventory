import { QueryClient, MutationCache } from '@tanstack/react-query'
import { toastManager } from '@/components/ui/toast'
import { ApiError } from './api'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Network drops get two quick retries, server errors one; client errors none. Keeps skeletons from hanging on a broken endpoint.
      retry: (n, e) => {
        if (!(e instanceof ApiError) || e.status === 0) return n < 2
        return e.status >= 500 && n < 1
      },
      retryDelay: (attempt) => 400 * 2 ** attempt,
    },
  },
  // Every mutation error surfaces as a toast unless the caller opts out (forms show field errors inline instead).
  mutationCache: new MutationCache({
    onError: (e, _v, _c, m) => {
      if (m.meta?.silent) return
      toastManager.add({ type: 'error', title: 'Could not save', description: e.message })
    },
  }),
})

declare module '@tanstack/react-query' {
  interface Register { mutationMeta: { silent?: boolean } }
}

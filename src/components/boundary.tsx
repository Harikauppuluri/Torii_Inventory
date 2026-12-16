import { Suspense, type ReactNode } from 'react'
import { QueryErrorResetBoundary } from '@tanstack/react-query'
import { ErrorBoundary, type FallbackProps } from 'react-error-boundary'
import { CircleAlertIcon, RotateCwIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ApiError } from '@/lib/api'
import { cn } from '@/lib/utils'

export function errorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 403) return 'You do not have permission to view this.'
    return error.message
  }
  return 'Something went wrong while loading this section.'
}

export function InlineError({ error, onRetry, className }: { error: unknown; onRetry?: () => void; className?: string }) {
  return (
    <div role="alert" className={cn('flex h-full min-h-24 flex-col items-center justify-center gap-2 rounded-xl border border-dashed p-4 text-center', className)}>
      <CircleAlertIcon className="size-5 text-destructive" />
      <p className="max-w-xs text-muted-foreground text-sm">{errorMessage(error)}</p>
      {onRetry && !(error instanceof ApiError && error.status === 403) && (
        <Button size="sm" variant="outline" onClick={onRetry}><RotateCwIcon /> Retry</Button>
      )}
    </div>
  )
}

/**
 * Component-level isolation: Suspense for loading + ErrorBoundary for failures, wired to TanStack Query's reset
 * so "Retry" refetches. One failing widget never blanks the page.
 */
export function Boundary({ fallback, children, className }: { fallback: ReactNode; children: ReactNode; className?: string }) {
  return (
    <QueryErrorResetBoundary>
      {({ reset }) => (
        <ErrorBoundary
          onReset={reset}
          fallbackRender={({ error, resetErrorBoundary }: FallbackProps) => (
            <InlineError error={error} onRetry={resetErrorBoundary} className={className} />
          )}
        >
          <Suspense fallback={fallback}>{children}</Suspense>
        </ErrorBoundary>
      )}
    </QueryErrorResetBoundary>
  )
}

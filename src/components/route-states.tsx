import { Link, useRouter, type ErrorComponentProps } from '@tanstack/react-router'
import { useQueryErrorResetBoundary } from '@tanstack/react-query'
import { useEffect } from 'react'
import { FileQuestionIcon, ShieldAlertIcon, TriangleAlertIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Skeleton } from '@/components/ui/skeleton'
import { ApiError } from '@/lib/api'
import { errorMessage } from './boundary'

export function PagePending() {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="space-y-2"><Skeleton className="h-6 w-48" /><Skeleton className="h-4 w-72" /></div>
      <Skeleton className="h-64 w-full rounded-xl" />
    </div>
  )
}

export function RouteError({ error, reset }: ErrorComponentProps) {
  const router = useRouter()
  const { reset: resetQueries } = useQueryErrorResetBoundary()
  useEffect(() => resetQueries(), [resetQueries])
  const status = error instanceof ApiError ? error.status : 0
  const forbidden = status === 403
  const Icon = forbidden ? ShieldAlertIcon : status === 410 || status === 404 ? FileQuestionIcon : TriangleAlertIcon
  return (
    <Empty className="min-h-[60vh]">
      <EmptyHeader>
        <EmptyMedia variant="icon"><Icon /></EmptyMedia>
        <EmptyTitle>{forbidden ? 'No access' : status === 410 ? 'Link unavailable' : 'Something went wrong'}</EmptyTitle>
        <EmptyDescription>{errorMessage(error)}</EmptyDescription>
      </EmptyHeader>
      {!forbidden && status !== 410 && (
        <EmptyContent><Button variant="outline" onClick={() => { reset(); router.invalidate() }}>Try again</Button></EmptyContent>
      )}
    </Empty>
  )
}

export function RouteNotFound() {
  return (
    <Empty className="min-h-[60vh]">
      <EmptyHeader>
        <EmptyMedia variant="icon"><FileQuestionIcon /></EmptyMedia>
        <EmptyTitle>Page not found</EmptyTitle>
        <EmptyDescription>The page you are looking for does not exist.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent><Button render={<Link to="/" />} variant="outline">Go to dashboard</Button></EmptyContent>
    </Empty>
  )
}

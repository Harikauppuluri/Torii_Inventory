import { createFileRoute } from '@tanstack/react-router'
import { Card } from '@/components/ui/card'
import { PageHeader } from '@/components/page-header'
import { Boundary } from '@/components/boundary'
import { BreakdownSkeleton } from '@/components/breakdown'
import { useConfig } from '@/lib/config'
import { guard } from '@/lib/guard'
import { stockSummaryQuery } from '../~stock/stock.api'
import { BlockCards } from './block-cards'

export const Route = createFileRoute('/_authorized/locations/')({
  beforeLoad: guard('stock.view'),
  loader: ({ context }) => { void context.queryClient.prefetchQuery(stockSummaryQuery()) },
  component: LocationsPage,
})

function LocationsPage() {
  const c = useConfig()
  return (
    <div className="space-y-6">
      <PageHeader title="Locations" description={`Every ${c.label('block').toLowerCase()} and ${c.label('floor').toLowerCase()} with its unit count. Open a ${c.label('floor').toLowerCase()} to see its ${c.label('area').toLowerCase()}s.`} />
      <Boundary className="min-h-40" fallback={<div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 3 }, (_, i) => <Card key={i} className="h-48 p-4"><BreakdownSkeleton rows={3} /></Card>)}</div>}>
        <BlockCards />
      </Boundary>
    </div>
  )
}

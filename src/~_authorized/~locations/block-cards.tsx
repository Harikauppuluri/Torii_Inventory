import { Link } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { ChevronRightIcon } from 'lucide-react'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { Truncated } from '@/components/truncated'
import { useConfig } from '@/lib/config'
import { fmtNumber } from '@shared/format'
import { stockSummaryQuery, type StockSummary } from '../~stock/stock.api'

/** One card per block, one row per floor with its unit count; rows link to the floor page. */
export function BlockCards() {
  const s = useSuspenseQuery(stockSummaryQuery()).data
  const c = useConfig()
  const qty = (list: StockSummary['floors'], id: string) => list.find((x) => x.key === id)?.quantity ?? 0
  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {c.locations.filter((b) => b.active).map((b) => (
        <Card key={b.id} className="gap-0 overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between gap-2 border-b py-3">
            <Link to="/stock" search={{ blockId: b.id }} className="min-w-0 hover:underline"><CardTitle><Truncated>{b.name}</Truncated></CardTitle></Link>
            <span className="num font-semibold text-lg">{fmtNumber(qty(s.blocks, b.id))}</span>
          </CardHeader>
          <ul className="divide-y">
            {b.floors.filter((f) => f.active).map((f) => (
              <li key={f.id}>
                <Link to="/locations/$floorId" params={{ floorId: f.id }} className="flex h-10 items-center gap-2 px-4 text-sm hover:bg-accent">
                  <Truncated className="flex-1">{f.name}</Truncated>
                  <span className="text-muted-foreground text-xs">{f.areas.length} {c.label('area').toLowerCase()}{f.areas.length === 1 ? '' : 's'}</span>
                  <span className="num w-14 text-right font-medium">{fmtNumber(qty(s.floors, f.id))}</span>
                  <ChevronRightIcon className="size-4 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </div>
  )
}


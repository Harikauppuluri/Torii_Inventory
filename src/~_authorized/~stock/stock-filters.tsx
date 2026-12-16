import { useEffect, useState } from 'react'
import { SearchIcon, SlidersHorizontalIcon, XIcon } from 'lucide-react'
import { Sheet, SheetFooter, SheetHeader, SheetPanel, SheetPopup, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { useMediaQuery } from '@/hooks/use-media-query'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Button } from '@/components/ui/button'
import { FilterSelect } from '@/components/filter-select'
import { useDebounced } from '@/hooks/use-debounced'
import type { indexConfig, AppConfig } from '@/lib/config'
import type { StockSearch } from './stock.search'

type Cfg = AppConfig & ReturnType<typeof indexConfig>

/** Cascading filters: picking a block narrows the floor list, a floor narrows the area list. */
export function StockFilters({ config, search, onChange }: { config: Cfg; search: StockSearch; onChange: (s: Partial<StockSearch>) => void }) {
  const [q, setQ] = useState(search.q ?? '')
  const debounced = useDebounced(q)
  useEffect(() => { if ((search.q ?? '') !== debounced) onChange({ q: debounced || undefined, page: undefined }) }, [debounced]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setQ(search.q ?? ''), [search.q])

  const blocks = config.locations
  const floors = blocks.filter((b) => !search.blockId || b.id === search.blockId).flatMap((b) =>
    b.floors.map((f) => ({ value: f.id, label: search.blockId ? f.name : `${b.name} · ${f.name}` })))
  const areas = blocks.flatMap((b) => b.floors)
    .filter((f) => (!search.blockId || f.blockId === search.blockId) && (!search.floorId || f.id === search.floorId))
    .flatMap((f) => f.areas.map((a) => ({ value: a.id, label: search.floorId ? a.name : `${f.name} · ${a.name}` })))
  const conditions = config.fieldByKey.get('condition')?.options ?? []
  const active = ['q', 'blockId', 'floorId', 'areaId', 'categoryId', 'condition'].some((k) => search[k as keyof StockSearch])
  const set = (patch: Partial<StockSearch>) => onChange({ ...patch, page: undefined })
  const isPhone = useMediaQuery('max-sm')
  const [sheet, setSheet] = useState(false)
  const activeCount = ['blockId', 'floorId', 'areaId', 'categoryId', 'condition'].filter((k) => search[k as keyof StockSearch]).length
  const clearAll = () => { setQ(''); onChange({ q: undefined, blockId: undefined, floorId: undefined, areaId: undefined, categoryId: undefined, condition: undefined, page: undefined }) }

  const selects = (wide: boolean) => (
    <>
      <FilterSelect className={wide ? 'w-full' : undefined} label={config.label('block', 'Blocks')} value={search.blockId} onChange={(blockId) => set({ blockId, floorId: undefined, areaId: undefined })}
        options={blocks.map((b) => ({ value: b.id, label: b.name }))} />
      <FilterSelect className={wide ? 'w-full' : undefined} label={config.label('floor', 'Floors')} value={search.floorId} onChange={(floorId) => set({ floorId, areaId: undefined })} options={floors} />
      <FilterSelect className={wide ? 'w-full' : 'w-48'} label={config.label('area', 'Areas')} value={search.areaId} onChange={(areaId) => set({ areaId })} options={areas} />
      <FilterSelect className={wide ? 'w-full' : undefined} label={config.label('category', 'Categories')} value={search.categoryId} onChange={(categoryId) => set({ categoryId })}
        options={config.categories.map((c) => ({ value: c.id, label: c.name }))} />
      {config.fieldByKey.has('condition') && (
        <FilterSelect className={wide ? 'w-full' : 'w-36'} label={config.label('condition')} value={search.condition} onChange={(condition) => set({ condition })}
          options={conditions.map((c) => ({ value: c, label: c }))} />
      )}
    </>
  )

  const searchBox = (
    <InputGroup className="min-w-0 flex-1 sm:w-64 sm:flex-none">
      <InputGroupAddon><SearchIcon /></InputGroupAddon>
      <InputGroupInput size="sm" placeholder="Search items, rooms, people…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search stock" />
    </InputGroup>
  )

  // Phones: search + one "Filters" button; the selects live in a bottom sheet instead of three rows of dropdowns.
  if (isPhone) {
    return (
      <div className="flex items-center gap-2">
        {searchBox}
        <Sheet open={sheet} onOpenChange={setSheet}>
          <SheetTrigger render={<Button size="sm" variant={activeCount ? 'default' : 'outline'} />}>
            <SlidersHorizontalIcon /> Filters{activeCount ? ` (${activeCount})` : ''}
          </SheetTrigger>
          <SheetPopup side="bottom">
            <SheetHeader><SheetTitle>Filters</SheetTitle></SheetHeader>
            <SheetPanel className="flex flex-col gap-3">{selects(true)}</SheetPanel>
            <SheetFooter>
              {activeCount > 0 && <Button variant="ghost" onClick={clearAll}>Clear all</Button>}
              <Button onClick={() => setSheet(false)}>Show results</Button>
            </SheetFooter>
          </SheetPopup>
        </Sheet>
      </div>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {searchBox}
      {selects(false)}
      {active && (
        <Button size="sm" variant="ghost" onClick={clearAll}>
          <XIcon /> Clear
        </Button>
      )}
    </div>
  )
}

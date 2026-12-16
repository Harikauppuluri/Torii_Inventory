import { useState } from 'react'
import { DownloadIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Menu, MenuItem, MenuPopup, MenuTrigger } from '@/components/ui/menu'
import { toastManager } from '@/components/ui/toast'
import type { StockQuery } from '@shared/schemas'
import { fmtNumber } from '@shared/format'
import { exportStock, fetchAllStock } from '@/lib/excel'
import type { AppConfig } from '@/lib/config'

/** Export the current filtered view or everything in scope. Works for signed-in users and share links (`base`). */
export function ExportButton({ config, filters, base = '/stock', hasFilters }: {
  config: Pick<AppConfig, 'fields' | 'settings'>; filters: Partial<StockQuery>; base?: string; hasFilters: boolean
}) {
  const [busy, setBusy] = useState(false)
  const run = async (q: Partial<StockQuery>, label: string) => {
    setBusy(true)
    const id = toastManager.add({ type: 'loading', title: 'Preparing export…', timeout: 0 })
    try {
      const rows = await fetchAllStock(q, base, (done, total) =>
        toastManager.update(id, { description: `${fmtNumber(done)} of ${fmtNumber(total)} rows` }))
      await exportStock(config, rows, label)
      toastManager.update(id, { type: 'success', title: 'Export ready', description: `${fmtNumber(rows.length)} rows`, timeout: 4000 })
    } catch (e) {
      toastManager.update(id, { type: 'error', title: 'Export failed', description: (e as Error).message, timeout: 6000 })
    } finally {
      setBusy(false)
    }
  }
  const { page: _p, pageSize: _s, ...current } = filters
  return (
    <Menu>
      <MenuTrigger render={<Button variant="outline" loading={busy} />}><DownloadIcon /> Export</MenuTrigger>
      <MenuPopup align="end">
        <MenuItem disabled={!hasFilters} onClick={() => run(current, 'filtered')}>Current filtered view</MenuItem>
        <MenuItem onClick={() => run({}, 'all')}>All stock</MenuItem>
      </MenuPopup>
    </Menu>
  )
}

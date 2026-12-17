import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Dialog, DialogClose, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { toastManager } from '@/components/ui/toast'
import { ImagePicker, StockImage } from '@/components/stock-image'
import { api } from '@/lib/api'
import { fmtDate, fmtNumber } from '@shared/format'
import { ConditionBadge, type ColumnContext } from './stock-columns'
import { stockKeys, type StockRow } from './stock.api'

/** Item preview: big photo + details. With no photo: placeholder, "No image set", and (for editors) add it right here. */
export function StockPreview({ row, ctx, editable, onClose }: { row: StockRow; ctx: ColumnContext; editable: boolean; onClose: () => void }) {
  const qc = useQueryClient()
  const [imageUrl, setImageUrl] = useState(row.imageUrl ?? '')
  const save = useMutation({
    mutationFn: (url: string) => api<StockRow>(`/stock/${row.id}/image`, { method: 'PATCH', json: { imageUrl: url } }),
    onSuccess: (_r, url) => { toastManager.add({ type: 'success', title: url ? 'Image saved' : 'Image removed' }); return qc.invalidateQueries({ queryKey: stockKeys.all }) },
  })
  const label = (k: string, d: string) => ctx.fields.find((f) => f.key === k)?.label ?? d
  const has = (k: string) => ctx.fields.some((f) => f.key === k)
  const details: [string, React.ReactNode][] = [
    [label('category', 'Category'), row.category.name],
    [label('area', 'Area'), `${row.block.name} · ${row.floor.name} · ${row.area.name}`],
    [label('quantity', 'Quantity'), fmtNumber(row.quantity)],
    ...(has('condition') ? [[label('condition', 'Condition'), <ConditionBadge value={row.condition} status={ctx.statusOf(row.condition ?? '')} />] as [string, React.ReactNode]] : []),
    ...(row.specification ? [[label('specification', 'Specification'), row.specification] as [string, React.ReactNode]] : []),
    ...(row.assignee ? [[label('assignee', 'Issued to'), row.assignee] as [string, React.ReactNode]] : []),
    ...(row.issuedAt ? [[label('issuedAt', 'Issued date'), fmtDate(row.issuedAt as unknown as string)] as [string, React.ReactNode]] : []),
    ...(row.remarks ? [[label('remarks', 'Remarks'), row.remarks] as [string, React.ReactNode]] : []),
  ]
  const current = save.isSuccess ? imageUrl : row.imageUrl ?? ''
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogPopup className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{row.item.name}</DialogTitle>
          <DialogDescription>{row.area.name}</DialogDescription>
        </DialogHeader>
        <DialogPanel className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="space-y-3">
            {current ? (
              <a href={current} target="_blank" rel="noreferrer noopener" title="Open full size">
                <StockImage url={current} alt={row.item.name} lazy={false} className="aspect-square w-full object-contain" />
              </a>
            ) : (
              <div className="space-y-2 text-center">
                <StockImage url="" alt={row.item.name} className="aspect-square w-full" />
                <p className="font-medium text-sm">No image set</p>
              </div>
            )}
            {editable && (
              <ImagePicker showPreview={false} value={imageUrl} alt={row.item.name} onChange={(url) => { setImageUrl(url); save.mutate(url) }} />
            )}
          </div>
          <dl className="grid content-start gap-3 text-sm">
            {details.map(([k, v]) => (
              <div key={k} className="grid grid-cols-[8rem_minmax(0,1fr)] gap-3 border-b pb-2 last:border-0">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="min-w-0 break-words">{v}</dd>
              </div>
            ))}
          </dl>
        </DialogPanel>
        <DialogFooter><DialogClose render={<Button variant="ghost" />}>Close</DialogClose></DialogFooter>
      </DialogPopup>
    </Dialog>
  )
}

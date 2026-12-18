import { useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { ImageIcon, PencilIcon, PlusIcon, VideoIcon } from 'lucide-react'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogClose, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Form } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { PageHeader } from '@/components/page-header'
import { DataTable, DataTableSkeleton, Pager, type Column } from '@/components/data-table'
import { InlineError } from '@/components/boundary'
import { Truncated } from '@/components/truncated'
import { UserAvatar } from '@/components/user-avatar'
import { StockImage } from '@/components/stock-image'
import { StaffMediaDialog, StaffMediaPicker } from '@/components/staff-media'
import { useConfig } from '@/lib/config'
import { ApiError } from '@/lib/api'
import { guard } from '@/lib/guard'
import { useCan } from '@/stores/auth.store'
import { cn } from '@/lib/utils'
import { fmtNumber } from '@shared/format'
import { stockListQuery } from '../~stock/stock.api'
import { buildStockColumns, stockColumnWidths } from '../~stock/stock-columns'
import { StockRowActions } from '../~stock/stock-row-actions'
import { peopleQuery, useSavePerson, useSavePersonMedia, type Person } from './staff.api'

export const Route = createFileRoute('/_authorized/staff/')({
  validateSearch: z.object({ person: z.string().optional().catch(undefined), page: z.number().int().min(1).optional().catch(undefined) }),
  beforeLoad: guard('staff.viewPrivate'),
  loader: ({ context }) => context.queryClient.ensureQueryData(peopleQuery),
  pendingComponent: () => <DataTableSkeleton widths={[undefined, 150, 180, 150, 100, 90, 56]} rows={6} />,
  component: StaffPage,
})

function PersonDialog({ person, onClose }: { person?: Person; onClose: () => void }) {
  const [v, setV] = useState({
    name: person?.name ?? '',
    email: person?.email ?? '',
    department: person?.department ?? '',
    active: person?.active ?? true,
    images: person?.images ?? [],
    videos: person?.videos ?? [],
  })
  const save = useSavePerson()
  const err = save.error instanceof ApiError ? save.error : null
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogPopup className="sm:max-w-xl">
        <Form className="contents" errors={err?.fields} onSubmit={(e) => { e.preventDefault(); save.mutate({ id: person?.id, ...v }, { onSuccess: onClose }) }}>
          <DialogHeader><DialogTitle>{person ? 'Edit person' : 'Add person'}</DialogTitle></DialogHeader>
          <DialogPanel className="max-h-[75vh] space-y-4 overflow-y-auto">
            {err && !err.fields && <p role="alert" className="text-destructive-foreground text-sm">{err.message}</p>}
            <Field name="name"><FieldLabel>Name</FieldLabel><Input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} required autoFocus /><FieldError /></Field>
            <Field name="department"><FieldLabel>Department / team</FieldLabel><Input value={v.department} onChange={(e) => setV({ ...v, department: e.target.value })} /></Field>
            <Field name="email"><FieldLabel>Email</FieldLabel><Input type="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} /><FieldError /></Field>
            {person && <Field><FieldLabel>Active</FieldLabel><Switch checked={v.active} onCheckedChange={(active) => setV({ ...v, active })} /></Field>}
            {person && v.name !== person.name && <p className="text-muted-foreground text-xs">Renaming also renames the {fmtNumber(person.holding.quantity)} item(s) they hold.</p>}
            <div className="space-y-1.5">
              <FieldLabel>Photos &amp; Videos</FieldLabel>
              <StaffMediaPicker
                images={v.images}
                videos={v.videos}
                onChangeImages={(images) => setV((cur) => ({ ...cur, images }))}
                onChangeVideos={(videos) => setV((cur) => ({ ...cur, videos }))}
              />
            </div>
          </DialogPanel>
          <DialogFooter>
            <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
            <Button type="submit" loading={save.isPending}>Save</Button>
          </DialogFooter>
        </Form>
      </DialogPopup>
    </Dialog>
  )
}

function Holdings({ name, page }: { name: string; page: number }) {
  const c = useConfig()
  const navigate = useNavigate({ from: Route.fullPath })
  const q = { assignee: name, page, pageSize: 10, sort: 'item' as const, dir: 'asc' as const }
  const list = useQuery(stockListQuery(q))
  const fields = c.fields.filter((f) => f.key !== 'assignee')
  if (list.isError) return <InlineError error={list.error} onRetry={() => list.refetch()} />
  if (!list.data) return <DataTableSkeleton widths={stockColumnWidths(fields, true)} rows={4} />
  return (
    <div className="space-y-3">
      <DataTable columns={buildStockColumns(c, { fields, actions: (r) => <StockRowActions row={r} /> })} rows={list.data.rows} getRowId={(r) => r.id} empty={`${name} holds nothing right now.`} />
      <Pager page={page} pageSize={10} total={list.data.total} onChange={(p) => navigate({ search: (s) => ({ ...s, page: p.page }), replace: true })} />
    </div>
  )
}

function StaffPage() {
  const people = useSuspenseQuery(peopleQuery).data
  const { person, page = 1 } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const canManage = useCan('people.manage')
  const [editing, setEditing] = useState<Person | 'new' | null>(null)
  const [mediaPerson, setMediaPerson] = useState<Person | null>(null)
  const saveMedia = useSavePersonMedia()

  const columns: Column<Person>[] = [
    {
      id: 'name', header: 'Name',
      cell: (p) => (
        <button type="button" className="flex min-w-0 items-center gap-2 text-left" onClick={() => navigate({ search: { person: p.name }, replace: true })}>
          <UserAvatar seed={p.id} name={p.name} className="size-7" />
          <Truncated className={cn('font-medium', person === p.name && 'text-primary')}>{p.name}</Truncated>
        </button>
      ),
    },
    { id: 'dept', header: 'Department', width: 150, cell: (p) => p.department },
    { id: 'email', header: 'Email', width: 180, cell: (p) => p.email },
    {
      id: 'media', header: 'Media', width: 155,
      cell: (p) => {
        const imgs = p.images?.length ?? 0
        const vids = p.videos?.length ?? 0
        return (
          <button
            type="button"
            onClick={() => setMediaPerson(p)}
            className="inline-flex items-center gap-1.5 rounded-md border bg-muted/30 px-2 py-1 text-xs font-medium hover:bg-muted"
          >
            {p.images?.[0] && (
              <StockImage url={p.images[0]} alt={p.name} className="size-5 rounded object-cover" />
            )}
            <span className="inline-flex items-center gap-1 text-muted-foreground">
              <ImageIcon className="size-3" /> {imgs}
            </span>
            <span className="inline-flex items-center gap-1 text-muted-foreground">
              <VideoIcon className="size-3" /> {vids}
            </span>
            {imgs === 0 && vids === 0 && canManage && <span className="text-primary">+ Add</span>}
          </button>
        )
      },
    },
    { id: 'qty', header: 'Holding', width: 100, align: 'right', cell: (p) => `${fmtNumber(p.holding.quantity)} units` },
    { id: 'status', header: 'Status', width: 92, cell: (p) => <Badge variant={p.active ? 'success' : 'secondary'}>{p.active ? 'Active' : 'Inactive'}</Badge> },
    ...(canManage ? [{ id: 'actions', header: <span className="sr-only">Actions</span>, width: 56, align: 'right' as const, cell: (p: Person) => <Button size="icon-sm" variant="outline" aria-label={`Edit ${p.name}`} onClick={() => setEditing(p)}><PencilIcon /></Button> }] : []),
  ]
  const total = people.reduce((n, p) => n + p.holding.quantity, 0)
  const selectedPersonObj = person ? people.find((p) => p.name === person) : undefined

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff"
        description={`${fmtNumber(people.length)} people · ${fmtNumber(total)} units issued. Click a name to see what they hold, or click Media to manage photos & videos.`}
        actions={canManage && <Button onClick={() => setEditing('new')}><PlusIcon /> Add person</Button>}
      />
      <DataTable columns={columns} rows={people} getRowId={(p) => p.id} empty="No one in the staff directory yet." />
      {person && (
        <section className="space-y-3" aria-label={`Held by ${person}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Held by {person}</h2>
            <div className="flex items-center gap-2">
              {selectedPersonObj && (
                <Button size="sm" variant="outline" onClick={() => setMediaPerson(selectedPersonObj)}>
                  <ImageIcon /> Photos &amp; Video ({(selectedPersonObj.images?.length ?? 0) + (selectedPersonObj.videos?.length ?? 0)})
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => navigate({ search: {}, replace: true })}>Close</Button>
            </div>
          </div>
          <Holdings name={person} page={page} />
        </section>
      )}
      {editing && <PersonDialog person={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {mediaPerson && (
        <StaffMediaDialog
          person={mediaPerson}
          editable={canManage}
          saving={saveMedia.isPending}
          onSave={(media) => saveMedia.mutate({ id: mediaPerson.id, ...media }, { onSuccess: () => setMediaPerson(null) })}
          onClose={() => setMediaPerson(null)}
        />
      )}
    </div>
  )
}

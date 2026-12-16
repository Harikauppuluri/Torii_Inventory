import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { EllipsisIcon, PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from '@/components/ui/menu'
import { Field, FieldLabel } from '@/components/ui/field'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { PageHeader } from '@/components/page-header'
import { NameDialog, type NamedValues } from '@/components/name-dialog'
import { ConfirmDialog } from '@/components/confirm'
import { FilterSelect } from '@/components/filter-select'
import { Truncated } from '@/components/truncated'
import { useConfig, type AreaDTO, type BlockDTO, type FloorDTO } from '@/lib/config'
import { guard } from '@/lib/guard'
import { send, useAdminMutation } from './admin.api'

export const Route = createFileRoute('/_authorized/admin/locations')({ beforeLoad: guard('locations.manage'), component: LocationsAdmin })

type Level = 'blocks' | 'floors' | 'areas'
type Entity = BlockDTO | FloorDTO | AreaDTO
type DialogState = { level: Level; entity?: Entity; parentId?: string } | null

function ItemMenu({ label, onEdit, onDelete, onAdd, addLabel }: { label: string; onEdit: () => void; onDelete: () => void; onAdd?: () => void; addLabel?: string }) {
  return (
    <Menu>
      <MenuTrigger render={<Button size="icon-sm" variant="ghost" aria-label={`Actions for ${label}`} />}><EllipsisIcon /></MenuTrigger>
      <MenuPopup align="end">
        {onAdd && <MenuItem onClick={onAdd}><PlusIcon /> {addLabel}</MenuItem>}
        <MenuItem onClick={onEdit}><PencilIcon /> Edit</MenuItem>
        <MenuSeparator />
        <MenuItem variant="destructive" onClick={onDelete}><Trash2Icon /> Delete</MenuItem>
      </MenuPopup>
    </Menu>
  )
}

function LocationsAdmin() {
  const c = useConfig()
  const [dialog, setDialog] = useState<DialogState>(null)
  const [kind, setKind] = useState<AreaDTO['kind']>('ROOM')
  const [deleting, setDeleting] = useState<{ level: Level; entity: Entity } | null>(null)
  const L = { blocks: c.label('block'), floors: c.label('floor'), areas: c.label('area') }

  const save = useAdminMutation(
    ({ level, id, body }: { level: Level; id?: string; body: object }) => send(id ? 'PATCH' : 'POST', `/admin/${level}${id ? `/${id}` : ''}`, body),
    { invalidate: [['config'], ['stock']], success: 'Saved', silent: true },
  )
  const remove = useAdminMutation(({ level, id }: { level: Level; id: string }) => send('DELETE', `/admin/${level}/${id}`), { invalidate: [['config']], success: 'Deleted' })

  const open = (d: DialogState) => { save.reset(); if (d?.level === 'areas') setKind((d.entity as AreaDTO | undefined)?.kind ?? 'ROOM'); setDialog(d) }
  const submit = (v: NamedValues) => {
    if (!dialog) return
    const parent = dialog.level === 'floors' ? { blockId: dialog.parentId } : dialog.level === 'areas' ? { floorId: dialog.parentId } : {}
    const body = { ...v, ...(dialog.entity ? {} : parent), ...(dialog.level === 'areas' && { kind }) }
    save.mutate({ level: dialog.level, id: dialog.entity?.id, body }, { onSuccess: () => setDialog(null) })
  }
  const inactive = (e: { active: boolean }) => !e.active && <Badge size="sm" variant="secondary" className="shrink-0">Inactive</Badge>

  return (
    <div className="space-y-6">
      <PageHeader
        title="Locations"
        description={`${L.blocks} → ${L.floors} → ${L.areas}. Names and labels are yours to change; rename the levels under Fields & labels.`}
        actions={<Button onClick={() => open({ level: 'blocks' })}><PlusIcon /> Add {L.blocks.toLowerCase()}</Button>}
      />
      {!c.locations.length && (
        <Empty><EmptyHeader><EmptyTitle>No locations yet</EmptyTitle><EmptyDescription>Add a {L.blocks.toLowerCase()} to get started, or create them during bulk import.</EmptyDescription></EmptyHeader></Empty>
      )}
      <div className="grid gap-4 xl:grid-cols-2">
        {c.locations.map((b) => (
          <Card key={b.id} className="gap-0 overflow-hidden">
            <CardHeader className="flex flex-row items-center gap-2 border-b py-3">
              <CardTitle className="min-w-0 flex-1 text-base"><Truncated>{b.name}</Truncated></CardTitle>
              {inactive(b)}
              <Button size="sm" variant="outline" onClick={() => open({ level: 'floors', parentId: b.id })}><PlusIcon /> {L.floors}</Button>
              <ItemMenu label={b.name} onEdit={() => open({ level: 'blocks', entity: b })} onDelete={() => setDeleting({ level: 'blocks', entity: b })} />
            </CardHeader>
            {!b.floors.length && <p className="px-4 py-6 text-center text-muted-foreground text-sm">No {L.floors.toLowerCase()}s yet.</p>}
            <ul className="divide-y">
              {b.floors.map((f) => (
                <li key={f.id} className="space-y-2 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 font-medium text-sm"><Truncated>{f.name}</Truncated></span>
                    {inactive(f)}
                    <Button size="xs" variant="ghost" onClick={() => open({ level: 'areas', parentId: f.id })}><PlusIcon /> {L.areas}</Button>
                    <ItemMenu label={f.name} onEdit={() => open({ level: 'floors', entity: f })} onDelete={() => setDeleting({ level: 'floors', entity: f })} />
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    {f.areas.map((a) => (
                      <div key={a.id} className="flex h-9 items-center gap-1.5 rounded-lg border bg-muted/30 ps-2.5 pe-1 text-sm">
                        <Truncated className="flex-1">{a.name}</Truncated>
                        {a.kind !== 'ROOM' && <Badge size="sm" variant="outline" className="shrink-0">{c.kindLabel(a.kind)}</Badge>}
                        {inactive(a)}
                        <ItemMenu label={a.name} onEdit={() => open({ level: 'areas', entity: a })} onDelete={() => setDeleting({ level: 'areas', entity: a })} />
                      </div>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>

      {dialog && (
        <NameDialog
          open onOpenChange={(o) => !o && setDialog(null)}
          title={`${dialog.entity ? 'Edit' : 'Add'} ${L[dialog.level].toLowerCase()}`}
          initial={dialog.entity} pending={save.isPending} error={save.error} onSubmit={submit}
          extra={dialog.level === 'areas' && (
            <Field>
              <FieldLabel>Type</FieldLabel>
              <FilterSelect className="w-full" label="Type" value={kind} onChange={(v) => setKind((v as AreaDTO['kind']) ?? 'ROOM')}
                options={(['ROOM', 'STORE', 'STAFF'] as const).map((k) => ({ value: k, label: c.kindLabel(k) }))} />
            </Field>
          )}
        />
      )}
      <ConfirmDialog
        open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)} destructive pending={remove.isPending}
        title={`Delete ${deleting?.entity.name}?`}
        description="Only empty locations can be deleted. If it holds stock or children, deactivate it instead."
        confirmLabel="Delete"
        onConfirm={() => deleting && remove.mutate({ level: deleting.level, id: deleting.entity.id }, { onSettled: () => setDeleting(null) })}
      />
    </div>
  )
}

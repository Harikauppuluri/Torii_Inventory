import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { PageHeader } from '@/components/page-header'
import { DataTable, type Column } from '@/components/data-table'
import { NameDialog } from '@/components/name-dialog'
import { ConfirmDialog } from '@/components/confirm'
import { useConfig, type CategoryDTO } from '@/lib/config'
import { guard } from '@/lib/guard'
import { send, useAdminMutation } from './admin.api'

export const Route = createFileRoute('/_authorized/admin/categories')({ beforeLoad: guard('categories.manage'), component: CategoriesAdmin })

function CategoriesAdmin() {
  const c = useConfig()
  const label = c.label('category')
  const [editing, setEditing] = useState<CategoryDTO | 'new' | null>(null)
  const [deleting, setDeleting] = useState<CategoryDTO | null>(null)
  const save = useAdminMutation(
    ({ id, ...body }: { id?: string; name: string; order: number; active: boolean }) => send(id ? 'PATCH' : 'POST', `/admin/categories${id ? `/${id}` : ''}`, body),
    { invalidate: [['config'], ['stock']], success: 'Saved', silent: true },
  )
  const remove = useAdminMutation((id: string) => send('DELETE', `/admin/categories/${id}`), { invalidate: [['config']], success: 'Deleted' })

  const columns: Column<CategoryDTO>[] = [
    { id: 'name', header: 'Name', cell: (r) => r.name },
    { id: 'order', header: 'Order', width: 90, align: 'right', cell: (r) => r.order },
    { id: 'status', header: 'Status', width: 110, cell: (r) => <Badge variant={r.active ? 'success' : 'secondary'}>{r.active ? 'Active' : 'Inactive'}</Badge> },
    {
      id: 'actions', header: <span className="sr-only">Actions</span>, width: 96, align: 'right',
      cell: (r) => (
        <span className="inline-flex gap-1">
          <Button size="icon-sm" variant="outline" aria-label={`Edit ${r.name}`} onClick={() => { save.reset(); setEditing(r) }}><PencilIcon /></Button>
          <Button size="icon-sm" variant="outline" aria-label={`Delete ${r.name}`} onClick={() => setDeleting(r)}><Trash2Icon /></Button>
        </span>
      ),
    },
  ]
  return (
    <div className="space-y-6">
      <PageHeader
        title={`${label} list`}
        description="Rename to fix spellings everywhere at once. Categories in use can be deactivated but not deleted."
        actions={<Button onClick={() => { save.reset(); setEditing('new') }}><PlusIcon /> Add {label.toLowerCase()}</Button>}
      />
      <DataTable columns={columns} rows={c.categories} getRowId={(r) => r.id} empty="No categories yet." />
      {editing && (
        <NameDialog
          open onOpenChange={(o) => !o && setEditing(null)}
          title={editing === 'new' ? `Add ${label.toLowerCase()}` : `Edit ${label.toLowerCase()}`}
          initial={editing === 'new' ? undefined : editing} pending={save.isPending} error={save.error}
          onSubmit={(v) => save.mutate({ id: editing === 'new' ? undefined : editing.id, ...v }, { onSuccess: () => setEditing(null) })}
        />
      )}
      <ConfirmDialog
        open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)} destructive pending={remove.isPending}
        title={`Delete ${deleting?.name}?`} description="Only categories with no items can be deleted." confirmLabel="Delete"
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSettled: () => setDeleting(null) })}
      />
    </div>
  )
}

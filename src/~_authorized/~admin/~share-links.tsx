import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { BanIcon, CheckIcon, CopyIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import { toastManager } from '@/components/ui/toast'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogClose, DialogDescription, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Form } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { PageHeader } from '@/components/page-header'
import { DataTable, DataTableSkeleton, type Column } from '@/components/data-table'
import { ConfirmDialog } from '@/components/confirm'
import { CheckList } from '@/components/check-list'
import { DatePicker } from '@/components/date-picker'
import { Truncated } from '@/components/truncated'
import { useConfig } from '@/lib/config'
import { ApiError } from '@/lib/api'
import { guard } from '@/lib/guard'
import { fmtDate } from '@shared/format'
import { send, shareLinksQuery, useAdminMutation, type ShareLinkDTO } from './admin.api'

export const Route = createFileRoute('/_authorized/admin/share-links')({
  beforeLoad: guard('share.manage'),
  loader: ({ context }) => context.queryClient.ensureQueryData(shareLinksQuery),
  pendingComponent: () => <DataTableSkeleton widths={[undefined, 240, 130, 120, 96]} rows={4} />,
  component: ShareLinksAdmin,
})

const shareUrl = (token: string) => `${location.origin}/share/${token}`

function CopyField({ value }: { value: string }) {
  const [done, setDone] = useState(false)
  return (
    <InputGroup>
      <InputGroupInput readOnly value={value} onFocus={(e) => e.currentTarget.select()} aria-label="Share link" />
      <InputGroupAddon align="inline-end">
        <Button size="icon-xs" variant="ghost" aria-label="Copy link" onClick={async () => { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 1500) }}>
          {done ? <CheckIcon /> : <CopyIcon />}
        </Button>
      </InputGroupAddon>
    </InputGroup>
  )
}

/** Fetches the (encrypted-at-rest) token on demand and copies the full URL. */
function CopyLinkButton({ link }: { link: ShareLinkDTO }) {
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle')
  const copy = async () => {
    setState('busy')
    try {
      const { token } = await api<{ token: string }>(`/share-links/${link.id}/token`)
      await navigator.clipboard.writeText(shareUrl(token))
      setState('done')
      setTimeout(() => setState('idle'), 1500)
    } catch (e) {
      setState('idle')
      toastManager.add({ type: 'error', title: 'Could not copy link', description: (e as Error).message })
    }
  }
  return (
    <Button size="icon-sm" variant="outline" aria-label={`Copy link for ${link.name}`} loading={state === 'busy'} onClick={copy}>
      {state === 'done' ? <CheckIcon /> : <CopyIcon />}
    </Button>
  )
}

function CreateDialog({ onClose }: { onClose: () => void }) {
  const c = useConfig()
  const [v, setV] = useState({ name: '', expiresAt: '', blockIds: [] as string[], floorIds: [] as string[], categoryIds: [] as string[], hiddenFields: [] as string[] })
  const [created, setCreated] = useState<ShareLinkDTO | null>(null)
  const save = useAdminMutation(
    () => send<ShareLinkDTO>('POST', '/share-links', { ...v, expiresAt: v.expiresAt ? new Date(`${v.expiresAt}T23:59:59`).toISOString() : null }),
    { invalidate: [['admin', 'share-links']], silent: true },
  )
  const err = save.error instanceof ApiError ? save.error : null
  const floors = c.locations.filter((b) => !v.blockIds.length || v.blockIds.includes(b.id))
    .flatMap((b) => b.floors.map((f) => ({ value: f.id, label: f.name, hint: b.name })))
  const shareable = c.fields.filter((f) => !f.sensitive && !['item', 'quantity'].includes(f.key))

  if (created?.token) {
    return (
      <Dialog open onOpenChange={(o) => !o && onClose()}>
        <DialogPopup className="sm:max-w-lg">
          <DialogHeader><DialogTitle>Link created</DialogTitle><DialogDescription>{created.name}</DialogDescription></DialogHeader>
          <DialogPanel className="space-y-3">
            <Alert variant="info"><AlertTitle>Anyone with this link can view the scoped stock</AlertTitle><AlertDescription>You can copy it again from the list any time, and revoke it there.</AlertDescription></Alert>
            <CopyField value={shareUrl(created.token)} />
          </DialogPanel>
          <DialogFooter><DialogClose render={<Button />}>Done</DialogClose></DialogFooter>
        </DialogPopup>
      </Dialog>
    )
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogPopup className="sm:max-w-2xl">
        <Form className="contents" errors={err?.fields} onSubmit={(e) => { e.preventDefault(); save.mutate(undefined, { onSuccess: (r) => setCreated(r) }) }}>
          <DialogHeader>
            <DialogTitle>New share link</DialogTitle>
            <DialogDescription>Read-only access for anyone with the link. Leave a scope empty to include everything.</DialogDescription>
          </DialogHeader>
          <DialogPanel className="space-y-4">
            {err && !err.fields && <p role="alert" className="text-destructive-foreground text-sm">{err.message}</p>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field name="name"><FieldLabel>Name</FieldLabel><Input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} placeholder="e.g. Audit team, Dec 2026" required autoFocus /><FieldError /></Field>
              <Field name="expiresAt"><FieldLabel>Expires on</FieldLabel><DatePicker aria-label="Expires on" placeholder="Never" value={v.expiresAt} min={new Date()} onChange={(d) => setV({ ...v, expiresAt: d ?? '' })} /><FieldDescription>Optional. Empty means until revoked.</FieldDescription></Field>
            </div>
            <CheckList legend={`${c.label('block')}s`} options={c.locations.map((b) => ({ value: b.id, label: b.name }))} value={v.blockIds} onChange={(blockIds) => setV({ ...v, blockIds, floorIds: v.floorIds.filter((id) => !blockIds.length || blockIds.includes(c.floorById.get(id)?.block.id ?? '')) })} />
            <CheckList legend={`${c.label('floor')}s`} options={floors} value={v.floorIds} onChange={(floorIds) => setV({ ...v, floorIds })} />
            <CheckList legend={`${c.label('category')}`} options={c.categories.map((x) => ({ value: x.id, label: x.name }))} value={v.categoryIds} onChange={(categoryIds) => setV({ ...v, categoryIds })} />
            <CheckList legend="Hide these columns" description="Sensitive fields (like who an item is issued to) are never shared."
              options={shareable.map((f) => ({ value: f.key, label: f.label }))} value={v.hiddenFields} onChange={(hiddenFields) => setV({ ...v, hiddenFields })} />
          </DialogPanel>
          <DialogFooter>
            <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
            <Button type="submit" loading={save.isPending}>Create link</Button>
          </DialogFooter>
        </Form>
      </DialogPopup>
    </Dialog>
  )
}

function status(l: ShareLinkDTO) {
  if (l.revokedAt) return <Badge variant="secondary">Revoked</Badge>
  if (l.expiresAt && new Date(l.expiresAt) < new Date()) return <Badge variant="warning">Expired</Badge>
  return <Badge variant="success">Active</Badge>
}

function ShareLinksAdmin() {
  const c = useConfig()
  const links = useSuspenseQuery(shareLinksQuery).data
  const [creating, setCreating] = useState(false)
  const [confirm, setConfirm] = useState<{ link: ShareLinkDTO; action: 'revoke' | 'delete' } | null>(null)
  const act = useAdminMutation(
    ({ link, action }: { link: ShareLinkDTO; action: 'revoke' | 'delete' }) => action === 'revoke' ? send('POST', `/share-links/${link.id}/revoke`) : send('DELETE', `/share-links/${link.id}`),
    { invalidate: [['admin', 'share-links']], success: (_r, v) => (v.action === 'revoke' ? 'Link revoked' : 'Link deleted') },
  )
  const names = (ids: string[], map: Map<string, { name: string }>) => ids.map((id) => map.get(id)?.name ?? '?').join(', ')
  const scope = (l: ShareLinkDTO) => [
    l.blockIds.length ? names(l.blockIds, c.blockById) : '', l.floorIds.length ? names(l.floorIds, c.floorById) : '', l.categoryIds.length ? names(l.categoryIds, c.categoryById) : '',
  ].filter(Boolean).join(' · ') || 'Everything'
  const columns: Column<ShareLinkDTO>[] = [
    { id: 'name', header: 'Name', cell: (l) => <Truncated className="font-medium">{l.name}</Truncated> },
    { id: 'scope', header: 'Scope', width: 260, cell: scope },
    { id: 'hidden', header: 'Hidden columns', width: 160, cell: (l) => l.hiddenFields.map((k) => c.label(k)).join(', ') || '—' },
    { id: 'expires', header: 'Expires', width: 120, cell: (l) => (l.expiresAt ? fmtDate(l.expiresAt) : 'Never') },
    { id: 'status', header: 'Status', width: 100, cell: status },
    {
      id: 'actions', header: <span className="sr-only">Actions</span>, width: 128, align: 'right',
      cell: (l) => (
        <span className="inline-flex gap-1">
          {!l.revokedAt && <CopyLinkButton link={l} />}
          {!l.revokedAt && <Button size="icon-sm" variant="outline" aria-label={`Revoke ${l.name}`} onClick={() => setConfirm({ link: l, action: 'revoke' })}><BanIcon /></Button>}
          <Button size="icon-sm" variant="outline" aria-label={`Delete ${l.name}`} onClick={() => setConfirm({ link: l, action: 'delete' })}><Trash2Icon /></Button>
        </span>
      ),
    },
  ]
  return (
    <div className="space-y-6">
      <PageHeader title="Share links" description="View-only public links with a scope, hidden columns and an optional expiry. Revoke any time." actions={<Button onClick={() => setCreating(true)}><PlusIcon /> New link</Button>} />
      <DataTable columns={columns} rows={links} getRowId={(l) => l.id} empty="No share links yet." />
      {creating && <CreateDialog onClose={() => setCreating(false)} />}
      <ConfirmDialog
        open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)} destructive pending={act.isPending}
        title={confirm?.action === 'revoke' ? `Revoke "${confirm.link.name}"?` : `Delete "${confirm?.link.name}"?`}
        description={confirm?.action === 'revoke' ? 'Anyone opening it will see that it was revoked. This cannot be undone.' : 'The link stops working and is removed from this list.'}
        confirmLabel={confirm?.action === 'revoke' ? 'Revoke' : 'Delete'}
        onConfirm={() => confirm && act.mutate(confirm, { onSettled: () => setConfirm(null) })}
      />
    </div>
  )
}

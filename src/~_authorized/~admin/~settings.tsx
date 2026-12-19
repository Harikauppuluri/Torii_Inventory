import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { DatabaseBackupIcon } from 'lucide-react'
import { Card, CardDescription, CardHeader, CardPanel, CardTitle } from '@/components/ui/card'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Form } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { toastManager } from '@/components/ui/toast'
import { PageHeader } from '@/components/page-header'
import { StorageOverview } from '@/components/storage-usage'
import { useConfig } from '@/lib/config'
import { ApiError } from '@/lib/api'
import { downloadBackup } from '@/lib/excel'
import { guard } from '@/lib/guard'
import { fmtDate, fmtNumber } from '@shared/format'
import { send, useAdminMutation } from './admin.api'

export const Route = createFileRoute('/_authorized/admin/settings')({ beforeLoad: guard('settings.manage'), component: SettingsPage })

function SettingsPage() {
  const c = useConfig()
  const [v, setV] = useState(c.settings)
  const [backingUp, setBackingUp] = useState(false)
  const save = useAdminMutation(() => send('PUT', '/admin/settings', v), { invalidate: [['config']], success: 'Settings saved', silent: true })
  const err = save.error instanceof ApiError ? save.error : null
  let preview = ''
  try { preview = `${new Intl.NumberFormat(v.locale).format(1234567)} · ${new Intl.DateTimeFormat(v.locale, { dateStyle: 'medium' }).format(new Date())}` } catch { preview = 'Unknown locale' }

  return (
    <div className="space-y-6">
      <PageHeader title="Settings" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">General</CardTitle><CardDescription>Shown in the sidebar, exports and share links.</CardDescription></CardHeader>
          <CardPanel>
            <Form className="flex flex-col gap-4" errors={err?.fields} onSubmit={(e) => { e.preventDefault(); save.mutate(undefined) }}>
              <Field name="orgName"><FieldLabel>Organisation name</FieldLabel><Input value={v.orgName} onChange={(e) => setV({ ...v, orgName: e.target.value })} required /><FieldError /></Field>
              <Field name="locale">
                <FieldLabel>Number and date format</FieldLabel>
                <Input value={v.locale} onChange={(e) => setV({ ...v, locale: e.target.value })} required placeholder="en-IN" />
                <FieldDescription>Locale code, e.g. en-IN, en-US, en-GB. Preview: <span className="num">{preview}</span></FieldDescription>
                <FieldError />
              </Field>
              <fieldset className="space-y-3">
                <legend className="mb-1 font-medium text-sm">Names of the area types</legend>
                <p className="text-muted-foreground text-xs">Used in badges, filters and the dashboard. Set an area's type in Admin → Locations.</p>
                {(['ROOM', 'STORE', 'STAFF'] as const).map((k) => (
                  <Field key={k} name={`areaKindLabels.${k}`}>
                    <FieldLabel>{{ ROOM: 'Ordinary rooms and spaces', STORE: 'Stores (available, unissued stock)', STAFF: 'Issued to people' }[k]}</FieldLabel>
                    <Input value={v.areaKindLabels[k]} onChange={(e) => setV({ ...v, areaKindLabels: { ...v.areaKindLabels, [k]: e.target.value } })} required maxLength={40} />
                  </Field>
                ))}
              </fieldset>
              <Button type="submit" className="self-start" loading={save.isPending}>Save</Button>
            </Form>
          </CardPanel>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Full backup</CardTitle>
            <CardDescription>Every stock line in the import-template layout (so it can be re-imported), plus locations, categories and fields.</CardDescription>
          </CardHeader>
          <CardPanel>
            <Button variant="outline" loading={backingUp} onClick={async () => {
              setBackingUp(true)
              try { await downloadBackup(c); toastManager.add({ type: 'success', title: 'Backup downloaded', description: fmtDate(new Date()) }) }
              catch (e) { toastManager.add({ type: 'error', title: 'Backup failed', description: (e as Error).message }) }
              finally { setBackingUp(false) }
            }}>
              <DatabaseBackupIcon /> Download backup (.xlsx)
            </Button>
            <p className="mt-3 text-muted-foreground text-xs">{fmtNumber(c.locations.length)} {c.label('block').toLowerCase()}s · {fmtNumber(c.categories.length)} categories · {fmtNumber(c.fields.length)} fields</p>
          </CardPanel>
        </Card>
      </div>
      <StorageOverview />
    </div>
  )
}

import { useMemo, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Undo2Icon, CheckCircle2Icon, CircleAlertIcon, DownloadIcon, FileSpreadsheetIcon, RotateCcwIcon, UploadIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardDescription, CardHeader, CardPanel, CardTitle } from '@/components/ui/card'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Progress } from '@/components/ui/progress'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { RadioGroup, Radio } from '@/components/ui/radio-group'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { toastManager } from '@/components/ui/toast'
import { PageHeader } from '@/components/page-header'
import { DataTable, Pager, type Column } from '@/components/data-table'
import { StatCard, StatGrid } from '@/components/stat-card'
import { Truncated } from '@/components/truncated'
import { useConfig, type FieldDTO } from '@/lib/config'
import { downloadTemplate } from '@/lib/excel'
import { guard } from '@/lib/guard'
import { cn } from '@/lib/utils'
import { fmtDate, fmtDateTime, fmtNumber } from '@shared/format'
import { importJobsQuery, type ImportJob } from './import.api'
import { ConfirmDialog } from '@/components/confirm'
import { api } from '@/lib/api'
import { useChunkedImport } from './use-chunked-import'
import type { ParsedRow } from './parse.worker'

export const Route = createFileRoute('/_authorized/import/')({
  beforeLoad: guard('stock.import'),
  loader: ({ context }) => { void context.queryClient.prefetchQuery(importJobsQuery) },
  component: ImportPage,
})

const STEPS = ['Choose file', 'Check', 'Upload', 'Apply'] as const
const JOB_BADGE: Record<ImportJob['status'], { label: string; variant: 'success' | 'secondary' | 'warning' | 'error' | 'outline' }> = {
  done: { label: 'Applied', variant: 'success' }, undone: { label: 'Undone', variant: 'secondary' }, expired: { label: 'Expired', variant: 'outline' },
  failed: { label: 'Stopped midway', variant: 'warning' }, committing: { label: 'Applying', variant: 'outline' }, uploading: { label: 'Uploading', variant: 'outline' }, ready: { label: 'Ready', variant: 'outline' },
}
function Steps({ at }: { at: number }) {
  return (
    <ol className="flex flex-wrap items-center gap-2 text-sm" aria-label="Import steps">
      {STEPS.map((s, i) => (
        <li key={s} className="flex items-center gap-2" aria-current={i === at ? 'step' : undefined}>
          <span className={cn('grid size-6 place-items-center rounded-full border font-medium text-xs', i < at && 'border-primary bg-primary text-primary-foreground', i === at && 'border-primary text-primary')}>{i + 1}</span>
          <span className={cn(i === at ? 'font-medium' : 'text-muted-foreground')}>{s}</span>
          {i < STEPS.length - 1 && <span className="h-px w-6 bg-border" aria-hidden />}
        </li>
      ))}
    </ol>
  )
}

function Dropzone({ onFile }: { onFile: (f: File) => void }) {
  const [over, setOver] = useState(false)
  return (
    <label
      onDragOver={(e) => { e.preventDefault(); setOver(true) }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) onFile(f) }}
      className={cn('flex min-h-48 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-6 text-center transition-colors hover:border-primary hover:bg-accent focus-within:outline-2 focus-within:outline-ring', over && 'border-primary bg-accent')}
    >
      <FileSpreadsheetIcon className="size-8 text-primary" />
      <span className="font-medium">Drop an Excel file here, or click to choose</span>
      <span className="text-muted-foreground text-sm">.xlsx, .xls or .csv. The file is read in your browser and sent in small pieces.</span>
      <input type="file" accept=".xlsx,.xls,.csv" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = '' }} />
    </label>
  )
}

function previewColumns(fields: FieldDTO[]): Column<ParsedRow>[] {
  const show = (v: unknown, f: FieldDTO) => (v === undefined || v === null || v === '' ? '' : f.type === 'date' && v instanceof Date ? fmtDate(v) : f.type === 'number' ? fmtNumber(Number(v)) : String(v))
  return [
    { id: 'row', header: 'Row', width: 64, align: 'right', cell: (r) => r.excelRow },
    {
      id: 'status', header: 'Status', width: 220,
      cell: (r) => r.errors.length
        ? <span className="flex min-w-0 items-center gap-1.5 text-destructive-foreground"><CircleAlertIcon className="size-4 shrink-0" /><Truncated title={r.errors.join('\n')}>{r.errors.join('; ')}</Truncated></span>
        : <Badge variant="success" size="sm">Ready</Badge>,
    },
    ...fields.map((f): Column<ParsedRow> => ({ id: f.key, header: f.label, width: f.key === 'item' ? 200 : 140, align: f.type === 'number' ? 'right' : 'left', cell: (r) => show(r.data[f.key], f) })),
  ]
}

async function downloadErrors(rows: ParsedRow[], fields: FieldDTO[]) {
  const XLSX = await import('xlsx')
  const aoa = [['Excel row', 'Problem', ...fields.map((f) => f.label)], ...rows.map((r) => [r.excelRow, r.errors.join('; '), ...fields.map((f) => r.data[f.key] ?? '')])]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa, { cellDates: true }), 'Errors')
  XLSX.writeFile(wb, 'import_errors.xlsx')
}

function ImportPage() {
  const config = useConfig()
  const fields = useMemo(() => config.fields.filter((f) => f.inTemplate), [config.fields])
  const { phase, parse, upload, commit, cancel, reset } = useChunkedImport(config.fields)
  const jobs = useQuery(importJobsQuery)
  const [mode, setMode] = useState<'add' | 'set'>('add')
  const [createMissing, setCreateMissing] = useState(true)
  const [onlyErrors, setOnlyErrors] = useState(false)
  const [page, setPage] = useState({ page: 1, pageSize: 10 })
  const [tplBusy, setTplBusy] = useState(false)
  const [undoing, setUndoing] = useState<ImportJob | null>(null)
  const qc = useQueryClient()
  const undo = useMutation({
    mutationFn: (id: string) => api<{ reversed: number }>(`/import/jobs/${id}/undo`, { method: 'POST' }),
    onSuccess: (r) => {
      toastManager.add({ type: 'success', title: 'Import undone', description: `${fmtNumber(r.reversed)} line(s) reversed` })
      return Promise.all(['stock', 'import', 'config', 'activity'].map((k) => qc.invalidateQueries({ queryKey: [k] })))
    },
  })

  const step = { idle: 0, parsing: 0, preview: 1, error: 1, uploading: 2, review: 3, committing: 3, done: 4 }[phase.name]
  const unfinished = jobs.data?.filter((j) => j.status === 'uploading' || j.status === 'ready' || j.status === 'committing') ?? []
  const alreadyDone = phase.name === 'preview' ? jobs.data?.find((j) => j.status === 'done' && j.fileHash === phase.fileHash) : undefined
  const resumable = phase.name === 'preview' ? unfinished.find((j) => j.fileHash === phase.fileHash) : undefined

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bulk import"
        description="Download the template, fill it in, and upload it. The template always matches your current fields and labels."
        actions={<Button variant="outline" loading={tplBusy} onClick={async () => { setTplBusy(true); try { await downloadTemplate(config) } catch (e) { toastManager.add({ type: 'error', title: 'Could not build template', description: (e as Error).message }) } finally { setTplBusy(false) } }}><DownloadIcon /> Download template</Button>}
      />
      <Steps at={step} />

      {(phase.name === 'idle' || phase.name === 'parsing') && (
        <>
          {phase.name === 'parsing'
            ? <Card className="min-h-48 items-center justify-center gap-3 p-6"><span className="text-muted-foreground text-sm">Reading {phase.fileName}…</span><Progress className="w-64" value={null} /></Card>
            : <Dropzone onFile={parse} />}
          {unfinished.length > 0 && (
            <Alert variant="info">
              <RotateCcwIcon />
              <AlertTitle>Unfinished import{unfinished.length > 1 ? 's' : ''}</AlertTitle>
              <AlertDescription>
                {unfinished.map((j) => `${j.fileName} (${j.status === 'committing' ? 'applying' : 'uploading'}, ${fmtDateTime(j.updatedAt)})`).join(' · ')}. Choose the same file again to continue where it stopped.
              </AlertDescription>
            </Alert>
          )}
        </>
      )}

      {phase.name === 'preview' && (() => {
        const r = phase.result
        const rows = onlyErrors ? r.rows.filter((x) => x.errors.length) : r.rows
        const shown = rows.slice((page.page - 1) * page.pageSize, page.page * page.pageSize)
        const blocked = r.missing.length > 0 || r.valid === 0
        return (
          <div className="space-y-4">
            <StatGrid>
              <StatCard label="File" value={<Truncated>{phase.fileName}</Truncated>} hint={`Sheet "${r.sheet}"`} />
              <StatCard label="Rows found" value={fmtNumber(r.rows.length)} />
              <StatCard label="Ready to import" value={fmtNumber(r.valid)} hint={`${fmtNumber(r.rows.filter((x) => !x.errors.length).reduce((n, x) => n + Number(x.data.quantity ?? 0), 0))} units`} />
              <StatCard label="With problems" value={fmtNumber(r.invalid)} hint={r.invalid ? 'Skipped unless fixed' : 'None'} />
            </StatGrid>
            {r.missing.length > 0 && <Alert variant="error"><CircleAlertIcon /><AlertTitle>Required columns not found</AlertTitle><AlertDescription>{r.missing.join(', ')}. Use the template, or rename the headers to match.</AlertDescription></Alert>}
            {r.unknown.length > 0 && <Alert variant="warning"><AlertTitle>Ignored columns</AlertTitle><AlertDescription>{r.unknown.join(', ')}. They don't match any field.</AlertDescription></Alert>}
            {alreadyDone && <Alert variant="warning"><AlertTitle>This exact file was already imported</AlertTitle><AlertDescription>On {fmtDateTime(alreadyDone.updatedAt)}. Importing it again with "Add" would double the quantities.</AlertDescription></Alert>}
            {resumable && <Alert variant="info"><RotateCcwIcon /><AlertTitle>Resuming</AlertTitle><AlertDescription>{resumable.receivedChunks.length} part(s) were already uploaded and will be skipped.</AlertDescription></Alert>}

            <Card>
              <CardHeader><CardTitle className="text-base">How to apply</CardTitle></CardHeader>
              <CardPanel className="grid gap-6 md:grid-cols-2">
                <RadioGroup value={mode} onValueChange={(v) => setMode(v as 'add' | 'set')} className="gap-3">
                  <Label className="flex items-start gap-2 font-normal"><Radio value="add" className="mt-0.5" /><span><span className="font-medium">Add to stock</span><span className="block text-muted-foreground text-xs">Quantities are added to matching lines. Use for new purchases.</span></span></Label>
                  <Label className="flex items-start gap-2 font-normal"><Radio value="set" className="mt-0.5" /><span><span className="font-medium">Set quantities</span><span className="block text-muted-foreground text-xs">Matching lines take the file's quantity. Use for a stock count.</span></span></Label>
                </RadioGroup>
                <Label className="flex items-start gap-3 font-normal">
                  <Switch checked={createMissing} onCheckedChange={setCreateMissing} />
                  <span><span className="font-medium">Create missing locations and categories</span><span className="block text-muted-foreground text-xs">If off, rows naming an unknown place or category are rejected.</span></span>
                </Label>
              </CardPanel>
            </Card>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label className="flex items-center gap-2 font-normal text-sm"><Switch checked={onlyErrors} onCheckedChange={(v) => { setOnlyErrors(v); setPage((p) => ({ ...p, page: 1 })) }} disabled={!r.invalid} /> Only rows with problems</Label>
              <div className="flex gap-2">
                {r.invalid > 0 && <Button variant="outline" onClick={() => downloadErrors(r.rows.filter((x) => x.errors.length), fields)}><DownloadIcon /> Problem rows</Button>}
                <Button variant="ghost" onClick={reset}>Choose another file</Button>
                <Button disabled={blocked} onClick={() => upload({ mode, createMissing })}><UploadIcon /> Upload {fmtNumber(r.valid)} rows</Button>
              </div>
            </div>
            <DataTable columns={previewColumns(fields)} rows={shown} getRowId={(x) => String(x.index)} empty="No rows" />
            <Pager page={page.page} pageSize={page.pageSize} total={rows.length} onChange={(p) => setPage((x) => ({ ...x, ...p }))} />
          </div>
        )
      })()}

      {(phase.name === 'uploading' || phase.name === 'committing') && (
        <Card className="items-center gap-4 p-8 text-center">
          <p className="font-medium">{phase.name === 'uploading' ? 'Uploading and checking' : 'Applying to stock'}… part {fmtNumber(phase.done)} of {fmtNumber(phase.total)}</p>
          <Progress className="w-full max-w-md" value={phase.total ? (phase.done / phase.total) * 100 : 0} />
          <p className="text-muted-foreground text-sm">Safe to stop: choose the same file again later to continue.</p>
          <Button variant="outline" onClick={cancel}>Pause</Button>
        </Card>
      )}

      {phase.name === 'review' && (
        <div className="space-y-4">
          <StatGrid>
            <StatCard label="Rows staged" value={fmtNumber(phase.staged)} />
            <StatCard label="Rejected by server" value={fmtNumber(phase.serverErrors.length)} />
            <StatCard label="New locations" value={fmtNumber(phase.creates.areas.length)} hint={phase.creates.blocks.length ? `${phase.creates.blocks.length} new ${config.label('block').toLowerCase()}s` : undefined} />
            <StatCard label="New categories" value={fmtNumber(phase.creates.categories.length)} />
          </StatGrid>
          {phase.creates.areas.length + phase.creates.categories.length > 0 && (
            <Alert variant="info"><AlertTitle>These will be created</AlertTitle><AlertDescription className="max-h-32 overflow-auto">{[...phase.creates.areas, ...phase.creates.categories.map((c) => `${config.label('category')}: ${c}`)].join(' · ')}</AlertDescription></Alert>
          )}
          {phase.serverErrors.length > 0 && (
            <Alert variant="warning"><AlertTitle>{fmtNumber(phase.serverErrors.length)} rows will be skipped</AlertTitle><AlertDescription className="max-h-40 overflow-auto">{phase.serverErrors.slice(0, 50).map((e) => `Row ${e.row}: ${e.message}`).join(' · ')}</AlertDescription></Alert>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={reset}>Cancel</Button>
            <Button disabled={!phase.staged} onClick={() => commit(phase.job)}>Apply {fmtNumber(phase.staged)} rows</Button>
          </div>
        </div>
      )}

      {phase.name === 'done' && (
        <Empty className="rounded-2xl border">
          <EmptyHeader>
            <EmptyMedia variant="icon"><CheckCircle2Icon className="text-success" /></EmptyMedia>
            <EmptyTitle>Import complete</EmptyTitle>
            <EmptyDescription>{fmtNumber(phase.job.summary?.applied ?? phase.job.totalRows)} rows applied from {phase.job.fileName}.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent className="flex-row justify-center">
            <Button variant="outline" onClick={reset}>Import another</Button>
            <Button render={<Link to="/stock" />}>View stock</Button>
          </EmptyContent>
        </Empty>
      )}

      {phase.name === 'error' && (
        <Alert variant="error">
          <CircleAlertIcon />
          <AlertTitle>{phase.canResume ? 'Import stopped' : 'Could not read the file'}</AlertTitle>
          <AlertDescription>{phase.message}</AlertDescription>
          <Button className="mt-2" size="sm" variant="outline" onClick={reset}>Start over</Button>
        </Alert>
      )}

      {jobs.data && jobs.data.some((j) => j.status !== 'uploading' && j.status !== 'ready') && (
        <Card>
          <CardHeader><CardTitle className="text-base">Recent imports</CardTitle><CardDescription>Your last 20 imports. Undo reverses every quantity an import changed.</CardDescription></CardHeader>
          <CardPanel className="pt-0">
            <ul className="divide-y text-sm">
              {jobs.data.filter((j) => j.status !== 'uploading' && j.status !== 'ready').map((j) => (
                <li key={j.id} className="flex min-h-11 flex-wrap items-center gap-3 py-1.5">
                  <Truncated className="min-w-32 flex-1">{j.fileName}</Truncated>
                  <Badge variant={JOB_BADGE[j.status].variant} size="sm">{JOB_BADGE[j.status].label}</Badge>
                  <span className="num w-20 text-right">{fmtNumber(j.summary?.applied ?? j.totalRows)} rows</span>
                  <span className="w-36 text-right text-muted-foreground">{fmtDateTime(j.updatedAt)}</span>
                  <span className="w-20 text-right">
                    {(j.status === 'done' || j.status === 'failed') && <Button size="xs" variant="outline" onClick={() => setUndoing(j)}><Undo2Icon /> Undo</Button>}
                  </span>
                </li>
              ))}
            </ul>
          </CardPanel>
        </Card>
      )}
      <ConfirmDialog
        open={!!undoing} onOpenChange={(o) => !o && setUndoing(null)} destructive pending={undo.isPending}
        title={`Undo "${undoing?.fileName}"?`}
        description="Every quantity this import added or set is reversed, and lines it created are removed. Stops (changing nothing) if any of those items has since been moved or issued below what the import added."
        confirmLabel="Undo import"
        onConfirm={() => undoing && undo.mutate(undoing.id, { onSettled: () => setUndoing(null) })}
      />
    </div>
  )
}

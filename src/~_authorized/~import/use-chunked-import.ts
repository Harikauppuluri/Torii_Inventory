import { useCallback, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ApiError, api } from '@/lib/api'
import type { FieldDefDTO } from '@shared/fields'
import type { ParseResult, ParsedRow } from './parse.worker'
import type { ChunkResult, ImportJob } from './import.api'

// ~250 rows ≈ 50–100 KB of JSON: far under Vercel's 4.5 MB body limit and a short DB transaction per request.
export const CHUNK_SIZE = 250

type Phase =
  | { name: 'idle' }
  | { name: 'parsing'; fileName: string }
  | { name: 'preview'; fileName: string; fileHash: string; result: ParseResult }
  | { name: 'uploading'; done: number; total: number }
  | { name: 'review'; job: ImportJob; serverErrors: ChunkResult['errors']; creates: ChunkResult['creates']; staged: number }
  | { name: 'committing'; done: number; total: number }
  | { name: 'done'; job: ImportJob }
  | { name: 'error'; message: string; canResume: boolean }

async function sha256(buf: ArrayBuffer) {
  const h = await crypto.subtle.digest('SHA-256', buf)
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Retry transient failures (network, 5xx, 429) with backoff; fail fast on 4xx the user must fix. */
async function withRetry<T>(fn: () => Promise<T>, signal: AbortSignal, tries = 4): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn()
    } catch (e) {
      const transient = !(e instanceof ApiError) || e.status === 0 || e.status === 429 || e.status >= 500
      if (!transient || i >= tries - 1 || signal.aborted) throw e
      await new Promise((r) => setTimeout(r, 500 * 2 ** i))
    }
  }
}

const chunksOf = (rows: ParsedRow[]) => Array.from({ length: Math.ceil(rows.length / CHUNK_SIZE) }, (_, i) => rows.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE))

export function useChunkedImport(fields: FieldDefDTO[]) {
  const [phase, setPhase] = useState<Phase>({ name: 'idle' })
  const abort = useRef<AbortController | null>(null)
  const preview = useRef<Extract<Phase, { name: 'preview' }> | null>(null)
  const qc = useQueryClient()

  const parse = useCallback(async (file: File) => {
    setPhase({ name: 'parsing', fileName: file.name })
    try {
      const buf = await file.arrayBuffer()
      const [fileHash, result] = await Promise.all([
        sha256(buf),
        new Promise<ParseResult>((resolve, reject) => {
          const w = new Worker(new URL('./parse.worker.ts', import.meta.url), { type: 'module' })
          w.onmessage = (e) => { w.terminate(); e.data.ok ? resolve(e.data.result) : reject(new Error(e.data.error)) }
          w.onerror = (e) => { w.terminate(); reject(new Error(e.message || 'Could not read this file')) }
          w.postMessage({ file: buf, fields }) // structured clone: buf is still needed for hashing
        }),
      ])
      const p = { name: 'preview' as const, fileName: file.name, fileHash, result }
      preview.current = p
      setPhase(p)
    } catch (e) {
      setPhase({ name: 'error', message: (e as Error).message, canResume: false })
    }
  }, [fields])

  /** Apply staged chunks one transaction at a time. Already-applied chunks are skipped server-side. */
  const commit = useCallback(async (job: ImportJob) => {
    const ctl = (abort.current = new AbortController())
    const total = Math.ceil(job.totalRows / job.chunkSize)
    const committed = new Set(job.committedChunks)
    let last: ImportJob = job
    try {
      setPhase({ name: 'committing', done: committed.size, total })
      for (let i = 0; i < total; i++) {
        if (committed.has(i)) continue
        if (ctl.signal.aborted) throw new DOMException('Cancelled', 'AbortError')
        last = await withRetry(() => api<ImportJob>(`/import/jobs/${job.id}/commit/${i}`, { method: 'POST', signal: ctl.signal }), ctl.signal)
        committed.add(i)
        setPhase({ name: 'committing', done: committed.size, total })
      }
      await Promise.all([qc.invalidateQueries({ queryKey: ['stock'] }), qc.invalidateQueries({ queryKey: ['config'] }), qc.invalidateQueries({ queryKey: ['import'] })])
      setPhase({ name: 'done', job: last })
    } catch (e) {
      const cancelled = (e as Error).name === 'AbortError'
      setPhase({ name: 'error', message: cancelled ? 'Paused. Choose the same file again to continue applying.' : (e as Error).message, canResume: true })
      void qc.invalidateQueries({ queryKey: ['import'] })
    }
  }, [qc])

  /** Stage every chunk the server doesn't have yet. Re-running with the same file resumes where it stopped. */
  const upload = useCallback(async (opts: { mode: 'add' | 'set'; createMissing: boolean }) => {
    const p = preview.current
    if (!p) return
    const ctl = (abort.current = new AbortController())
    const valid = p.result.rows.filter((r) => !r.errors.length)
    const chunks = chunksOf(valid)
    try {
      const job = await api<ImportJob>('/import/jobs', {
        method: 'POST',
        json: { fileName: p.fileName, fileHash: p.fileHash, totalRows: valid.length, chunkSize: CHUNK_SIZE, ...opts },
      })
      if (job.status === 'committing') return void commit(job) // upload finished earlier; continue applying
      const have = new Set(job.receivedChunks)
      let done = have.size
      const serverErrors: ChunkResult['errors'] = []
      const creates: ChunkResult['creates'] = { blocks: [], floors: [], areas: [], categories: [] }
      let staged = 0
      setPhase({ name: 'uploading', done, total: chunks.length })
      // ponytail: re-staged chunks are re-validated, so resumed jobs re-send all chunks once to rebuild the review summary.
      for (let i = 0; i < chunks.length; i++) {
        if (ctl.signal.aborted) throw new DOMException('Cancelled', 'AbortError')
        const r = await withRetry(() => api<ChunkResult>(`/import/jobs/${job.id}/chunks/${i}`, {
          method: 'PUT', signal: ctl.signal,
          json: { startRow: i * CHUNK_SIZE, rows: chunks[i].map((c) => c.data) },
        }), ctl.signal)
        staged += r.staged
        serverErrors.push(...r.errors.map((x) => ({ ...x, row: valid[x.row]?.excelRow ?? x.row })))
        for (const k of Object.keys(creates) as (keyof typeof creates)[]) creates[k] = [...new Set([...creates[k], ...r.creates[k]])]
        if (!have.has(i)) done++
        setPhase({ name: 'uploading', done: Math.min(done, chunks.length), total: chunks.length })
      }
      setPhase({ name: 'review', job: await api<ImportJob>(`/import/jobs/${job.id}`), serverErrors, creates, staged })
    } catch (e) {
      const cancelled = (e as Error).name === 'AbortError'
      setPhase({ name: 'error', message: cancelled ? 'Upload paused. Choose the same file again to resume.' : (e as Error).message, canResume: true })
    }
  }, [commit])

  const cancel = () => abort.current?.abort()
  const reset = () => { abort.current?.abort(); preview.current = null; setPhase({ name: 'idle' }) }
  return { phase, parse, upload, commit, cancel, reset }
}

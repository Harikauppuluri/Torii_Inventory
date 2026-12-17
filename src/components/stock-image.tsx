import { useEffect, useRef, useState } from 'react'
import { ImageIcon, ImageOffIcon, LinkIcon, Trash2Icon, UploadIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'

/** Neutral placeholder tile: same size as the image it stands in for. */
export function ImagePlaceholder({ className, broken }: { className?: string; broken?: boolean }) {
  const Icon = broken ? ImageOffIcon : ImageIcon
  return (
    <span className={cn('flex items-center justify-center rounded-md border border-dashed bg-muted text-muted-foreground', className)} aria-hidden>
      <Icon className="size-[40%] max-h-10 max-w-10" />
    </span>
  )
}

/** Image with lazy loading, no referrer (pasted third-party links), and a placeholder when empty or broken. */
export function StockImage({ url, alt, className, lazy = true }: { url?: string; alt: string; className?: string; lazy?: boolean }) {
  const [broken, setBroken] = useState(false)
  useEffect(() => setBroken(false), [url])
  if (!url || broken) return <ImagePlaceholder className={className} broken={!!url && broken} />
  return <img src={url} alt={alt} loading={lazy ? 'lazy' : undefined} referrerPolicy="no-referrer" onError={() => setBroken(true)} className={cn('rounded-md bg-muted object-cover', className)} />
}

/** Shrink in the browser (max 1600px, WebP) so uploads are small and stay under Vercel's 4.5 MB request limit. */
export async function downscale(file: File, max = 1600): Promise<Blob> {
  if (file.type === 'image/gif') return file // keep animation
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not process this image'))), 'image/webp', 0.85))
}

export async function uploadImage(file: File) {
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file')
  const blob = await downscale(file)
  return (await api<{ url: string }>('/uploads/image', { method: 'POST', body: blob, headers: { 'content-type': blob.type } })).url
}

const isHttpUrl = (v: string) => { try { return ['http:', 'https:'].includes(new URL(v).protocol) } catch { return false } }

/** Upload a file or paste a link; shows the current image and lets you remove it. */
export function ImagePicker({ value, onChange, alt, showPreview = true }: { value: string; onChange: (url: string) => void; alt: string; showPreview?: boolean }) {
  const file = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [mode, setMode] = useState<'idle' | 'url'>('idle')
  const [draft, setDraft] = useState('')
  const pick = async (f?: File) => {
    if (!f) return
    setBusy(true); setError('')
    try { onChange(await uploadImage(f)) } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <div className="flex items-start gap-3">
      {showPreview && <StockImage url={value} alt={alt} lazy={false} className="size-20 shrink-0" />}
      <div className="min-w-0 flex-1 space-y-2">
        {mode === 'url' ? (
          <div className="flex gap-2">
            <Input autoFocus placeholder="https://…/photo.jpg" value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Image link"
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (isHttpUrl(draft)) { onChange(draft.trim()); setMode('idle') } } }} />
            <Button size="sm" disabled={!isHttpUrl(draft)} onClick={() => { onChange(draft.trim()); setMode('idle') }}>Use</Button>
            <Button size="sm" variant="ghost" onClick={() => setMode('idle')}>Cancel</Button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" loading={busy} onClick={() => file.current?.click()}><UploadIcon /> {value ? 'Replace' : 'Upload image'}</Button>
            <Button size="sm" variant="outline" onClick={() => { setDraft(''); setMode('url') }}><LinkIcon /> Image link</Button>
            {value && <Button size="sm" variant="ghost" onClick={() => onChange('')}><Trash2Icon /> Remove</Button>}
          </div>
        )}
        <p className={cn('text-xs', error ? 'text-destructive-foreground' : 'text-muted-foreground')}>{error || 'JPEG, PNG, WebP or GIF. Large photos are shrunk automatically.'}</p>
        <input ref={file} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" tabIndex={-1} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
      </div>
    </div>
  )
}

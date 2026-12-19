import { useRef, useState } from 'react'
import { put } from '@vercel/blob/client'
import { ExternalLinkIcon, FilmIcon, ImageIcon, LinkIcon, PlusIcon, Trash2Icon, UploadIcon, VideoIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogDescription, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { StockImage, uploadImage } from '@/components/stock-image'
import { MediaStoragePill } from '@/components/storage-usage'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'

const isHttpUrl = (v: string) => {
  try { return ['http:', 'https:'].includes(new URL(v.trim()).protocol) } catch { return false }
}

const VIDEO_MIMES = new Set(['video/mp4', 'video/webm', 'video/quicktime', 'video/ogg'])

export async function uploadVideo(file: File, onProgress?: (pct: number) => void): Promise<string> {
  const mime = (file.type || '').split(';')[0].trim().toLowerCase()
  if (!VIDEO_MIMES.has(mime)) {
    throw new Error('Use an MP4, WebM, MOV or OGG video file')
  }
  if (file.size > 100 * 1024 * 1024) {
    throw new Error('Video must be 100 MB or smaller')
  }
  const { clientToken, pathname, contentType } = await api<{
    clientToken: string
    pathname: string
    contentType: string
  }>('/uploads/video-token', {
    method: 'POST',
    json: { contentType: mime },
  })

  const blob = await put(pathname, file, {
    access: 'public',
    token: clientToken,
    contentType,
    multipart: file.size > 5 * 1024 * 1024,
    onUploadProgress: onProgress ? (p) => onProgress(Math.round(p.percentage)) : undefined,
  })
  return blob.url
}

function VideoPreview({ url }: { url: string }) {
  const [failed, setFailed] = useState(false)
  if (failed) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noreferrer noopener"
        className="flex items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2 text-xs text-primary hover:underline"
      >
        <span className="flex min-w-0 items-center gap-2">
          <FilmIcon className="size-4 shrink-0" />
          <span className="truncate">{url}</span>
        </span>
        <ExternalLinkIcon className="size-3.5 shrink-0" />
      </a>
    )
  }
  return (
    <video
      src={url}
      controls
      preload="metadata"
      onError={() => setFailed(true)}
      className="max-h-52 w-full rounded-md bg-black object-contain"
    />
  )
}

export function StaffMediaPicker({
  images,
  videos,
  onChangeImages,
  onChangeVideos,
}: {
  images: string[]
  videos: string[]
  onChangeImages: (next: string[]) => void
  onChangeVideos: (next: string[]) => void
}) {
  const imageInput = useRef<HTMLInputElement>(null)
  const videoInput = useRef<HTMLInputElement>(null)
  const [imgBusy, setImgBusy] = useState('')
  const [vidBusy, setVidBusy] = useState('')
  const [error, setError] = useState('')
  const [imgLinkMode, setImgLinkMode] = useState(false)
  const [imgDraft, setImgDraft] = useState('')
  const [vidLinkMode, setVidLinkMode] = useState(false)
  const [vidDraft, setVidDraft] = useState('')

  const pickImages = async (files: FileList | null) => {
    if (!files?.length) return
    setError('')
    const list = Array.from(files).slice(0, Math.max(0, 20 - images.length))
    if (!list.length) {
      setError('Maximum 20 images allowed per staff member')
      return
    }
    const added: string[] = []
    try {
      for (let i = 0; i < list.length; i++) {
        setImgBusy(`Uploading ${i + 1}/${list.length}…`)
        const url = await uploadImage(list[i])
        added.push(url)
      }
      onChangeImages([...images, ...added])
    } catch (e) {
      if (added.length) onChangeImages([...images, ...added])
      setError((e as Error).message)
    } finally {
      setImgBusy('')
    }
  }

  const pickVideos = async (files: FileList | null) => {
    if (!files?.length) return
    setError('')
    const list = Array.from(files).slice(0, Math.max(0, 10 - videos.length))
    if (!list.length) {
      setError('Maximum 10 videos allowed per staff member')
      return
    }
    const added: string[] = []
    try {
      for (let i = 0; i < list.length; i++) {
        const prefix = list.length > 1 ? `Video ${i + 1}/${list.length}: ` : 'Uploading video '
        setVidBusy(`${prefix}0%`)
        const url = await uploadVideo(list[i], (pct) => setVidBusy(`${prefix}${pct}%`))
        added.push(url)
      }
      onChangeVideos([...videos, ...added])
    } catch (e) {
      if (added.length) onChangeVideos([...videos, ...added])
      setError((e as Error).message)
    } finally {
      setVidBusy('')
    }
  }

  return (
    <div className="space-y-4 rounded-lg border bg-muted/20 p-3.5">
      {error && <p role="alert" className="text-xs font-medium text-destructive-foreground">{error}</p>}

      {/* Multiple Images */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
            <ImageIcon className="size-3.5 text-muted-foreground" />
            <span>Images ({images.length}/20)</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Button type="button" size="xs" variant="outline" loading={!!imgBusy} onClick={() => imageInput.current?.click()}>
              <UploadIcon /> {imgBusy || 'Add images'}
            </Button>
            <Button type="button" size="xs" variant="outline" onClick={() => { setImgDraft(''); setImgLinkMode((v) => !v) }}>
              <LinkIcon /> Image link
            </Button>
          </div>
        </div>

        <input
          ref={imageInput}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => { pickImages(e.target.files); e.target.value = '' }}
        />

        {imgLinkMode && (
          <div className="flex gap-2">
            <Input
              autoFocus
              placeholder="https://…/photo.jpg"
              value={imgDraft}
              onChange={(e) => setImgDraft(e.target.value)}
              aria-label="Staff image link"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  if (isHttpUrl(imgDraft) && images.length < 20) {
                    onChangeImages([...images, imgDraft.trim()])
                    setImgDraft('')
                    setImgLinkMode(false)
                  }
                }
              }}
            />
            <Button
              type="button"
              size="sm"
              disabled={!isHttpUrl(imgDraft) || images.length >= 20}
              onClick={() => {
                onChangeImages([...images, imgDraft.trim()])
                setImgDraft('')
                setImgLinkMode(false)
              }}
            >
              Add
            </Button>
          </div>
        )}

        {images.length > 0 ? (
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
            {images.map((url, idx) => (
              <div key={`${url}-${idx}`} className="group relative aspect-square overflow-hidden rounded-md border bg-background">
                <a href={url} target="_blank" rel="noreferrer noopener" title="Open full image" className="block size-full">
                  <StockImage url={url} alt={`Staff photo ${idx + 1}`} lazy={false} className="size-full object-cover" />
                </a>
                <button
                  type="button"
                  aria-label={`Remove image ${idx + 1}`}
                  onClick={() => onChangeImages(images.filter((_, i) => i !== idx))}
                  className="absolute right-1 top-1 rounded bg-black/70 p-1 text-white opacity-90 transition hover:bg-destructive"
                >
                  <Trash2Icon className="size-3" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Select one or more photos (JPEG, PNG, WebP, GIF) or add links.</p>
        )}
      </div>

      <div className="border-t pt-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
            <VideoIcon className="size-3.5 text-muted-foreground" />
            <span>Videos ({videos.length}/10)</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Button type="button" size="xs" variant="outline" loading={!!vidBusy} onClick={() => videoInput.current?.click()}>
              <PlusIcon /> {vidBusy || 'Add video'}
            </Button>
            <Button type="button" size="xs" variant="outline" onClick={() => { setVidDraft(''); setVidLinkMode((v) => !v) }}>
              <LinkIcon /> Video link
            </Button>
          </div>
        </div>

        <input
          ref={videoInput}
          type="file"
          multiple
          accept="video/mp4,video/webm,video/quicktime,video/ogg"
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => { pickVideos(e.target.files); e.target.value = '' }}
        />

        {vidLinkMode && (
          <div className="flex gap-2">
            <Input
              autoFocus
              placeholder="https://…/video.mp4"
              value={vidDraft}
              onChange={(e) => setVidDraft(e.target.value)}
              aria-label="Staff video link"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  if (isHttpUrl(vidDraft) && videos.length < 10) {
                    onChangeVideos([...videos, vidDraft.trim()])
                    setVidDraft('')
                    setVidLinkMode(false)
                  }
                }
              }}
            />
            <Button
              type="button"
              size="sm"
              disabled={!isHttpUrl(vidDraft) || videos.length >= 10}
              onClick={() => {
                onChangeVideos([...videos, vidDraft.trim()])
                setVidDraft('')
                setVidLinkMode(false)
              }}
            >
              Add
            </Button>
          </div>
        )}

        {videos.length > 0 ? (
          <div className="space-y-2.5">
            {videos.map((url, idx) => (
              <div key={`${url}-${idx}`} className="relative rounded-md border bg-background p-1.5">
                <VideoPreview url={url} />
                <div className="mt-1.5 flex items-center justify-between gap-2 px-1">
                  <a href={url} target="_blank" rel="noreferrer noopener" className="truncate text-xs text-muted-foreground hover:text-foreground">
                    Video {idx + 1}
                  </a>
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    onClick={() => onChangeVideos(videos.filter((_, i) => i !== idx))}
                  >
                    <Trash2Icon /> Remove
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Upload MP4, WebM, MOV, or OGG videos (up to 100 MB) or add a video link.</p>
        )}
      </div>
    </div>
  )
}

export function StaffMediaDialog({
  person,
  editable,
  saving,
  onSave,
  onClose,
}: {
  person: { id: string; name: string; images: string[]; videos: string[] }
  editable: boolean
  saving?: boolean
  onSave: (media: { images: string[]; videos: string[] }) => void
  onClose: () => void
}) {
  const [images, setImages] = useState<string[]>(person.images ?? [])
  const [videos, setVideos] = useState<string[]>(person.videos ?? [])
  const [activeImg, setActiveImg] = useState(person.images?.[0] ?? '')
  const dirty =
    JSON.stringify(images) !== JSON.stringify(person.images ?? []) ||
    JSON.stringify(videos) !== JSON.stringify(person.videos ?? [])

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogPopup className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{person.name} — Photos & Video</DialogTitle>
          <DialogDescription>
            {images.length} photo(s) · {videos.length} video(s)
          </DialogDescription>
          {editable && <MediaStoragePill className="mt-1 self-start" />}
        </DialogHeader>
        <DialogPanel className="max-h-[75vh] space-y-5 overflow-y-auto">
          {!editable ? (
            <>
              {images.length > 0 && (
                <div className="space-y-2.5">
                  <div className="text-xs font-medium text-muted-foreground">Photos</div>
                  {activeImg && (
                    <a href={activeImg} target="_blank" rel="noreferrer noopener" className="block">
                      <StockImage url={activeImg} alt={person.name} lazy={false} className="max-h-72 w-full object-contain" />
                    </a>
                  )}
                  <div className="grid grid-cols-5 gap-2 sm:grid-cols-6">
                    {images.map((url, idx) => (
                      <button
                        key={`${url}-${idx}`}
                        type="button"
                        onClick={() => setActiveImg(url)}
                        className={cn(
                          'aspect-square overflow-hidden rounded-md border',
                          activeImg === url ? 'ring-2 ring-primary' : 'opacity-80 hover:opacity-100',
                        )}
                      >
                        <StockImage url={url} alt={`${person.name} ${idx + 1}`} lazy={false} className="size-full object-cover" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {videos.length > 0 && (
                <div className="space-y-2.5">
                  <div className="text-xs font-medium text-muted-foreground">Videos</div>
                  <div className="space-y-3">
                    {videos.map((url, idx) => (
                      <VideoPreview key={`${url}-${idx}`} url={url} />
                    ))}
                  </div>
                </div>
              )}
              {images.length === 0 && videos.length === 0 && (
                <p className="py-6 text-center text-sm text-muted-foreground">No photos or videos added for {person.name} yet.</p>
              )}
            </>
          ) : (
            <StaffMediaPicker
              images={images}
              videos={videos}
              onChangeImages={setImages}
              onChangeVideos={setVideos}
            />
          )}
        </DialogPanel>
        <DialogFooter>
          <DialogClose render={<Button variant="ghost" />}>Close</DialogClose>
          {editable && (
            <Button
              type="button"
              disabled={!dirty}
              loading={saving}
              onClick={() => onSave({ images, videos })}
            >
              Save media
            </Button>
          )}
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  )
}

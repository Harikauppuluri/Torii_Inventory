import express, { Router, type Request, type Response, type NextFunction } from 'express'
import crypto from 'node:crypto'
import { del, list, put } from '@vercel/blob'
import { generateClientTokenFromReadWriteToken } from '@vercel/blob/client'
import { z } from 'zod'
import { type StorageReport } from '../../shared/format.js'
import { HttpError, parse } from '../http.js'
import { can } from '../middleware/auth.js'
import { prisma } from '../prisma.js'

const IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
}
const VIDEO_TYPES: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'video/ogg': 'ogv',
}

const configured = () => !!process.env.BLOB_READ_WRITE_TOKEN

const requireMediaPermission = (req: Request, _res: Response, next: NextFunction) => {
  if (!can(req, 'stock.edit') && !can(req, 'people.manage')) {
    throw new HttpError(403, 'forbidden', 'You do not have permission to upload media')
  }
  next()
}

/** Only files we stored are ever deleted; pasted third-party URLs are left alone. */
export const isOurBlob = (url: string) => /^https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\//i.test(url)

export async function deleteBlob(url: string | null | undefined) {
  if (!url || !isOurBlob(url) || !configured()) return
  await del(url).catch((e) => console.warn('[blob] delete failed', url, e?.message))
}

export const uploadsRouter = Router()

// The browser downscales images first (max 1600px WebP), so files are well under Vercel's 4.5 MB body limit.
uploadsRouter.post('/image', requireMediaPermission, express.raw({ type: 'image/*', limit: '4mb' }), async (req, res) => {
  if (!configured()) throw new HttpError(503, 'storage_off', 'Image storage is not configured. Add a Vercel Blob store (BLOB_READ_WRITE_TOKEN).')
  const type = String(req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase()
  const ext = IMAGE_TYPES[type]
  if (!ext) throw new HttpError(415, 'bad_type', 'Use a JPEG, PNG, WebP or GIF image')
  if (!Buffer.isBuffer(req.body) || !req.body.length) throw new HttpError(400, 'empty', 'The file is empty')
  const blob = await put(`stock/${crypto.randomUUID()}.${ext}`, req.body, { access: 'public', contentType: type, addRandomSuffix: true })
  res.status(201).json({ url: blob.url })
})

const videoTokenSchema = z.object({
  contentType: z.string().trim().toLowerCase(),
})

/** Issue a short-lived client token so large videos upload directly to Vercel Blob without hitting Vercel's 4.5 MB body limit. */
uploadsRouter.post('/video-token', requireMediaPermission, async (req, res) => {
  if (!configured()) throw new HttpError(503, 'storage_off', 'Media storage is not configured. Add a Vercel Blob store (BLOB_READ_WRITE_TOKEN).')
  const { contentType } = parse(videoTokenSchema, req.body)
  const mime = contentType.split(';')[0].trim()
  const ext = VIDEO_TYPES[mime]
  if (!ext) throw new HttpError(415, 'bad_type', 'Use an MP4, WebM, MOV or OGG video')
  const pathname = `staff/videos/${crypto.randomUUID()}.${ext}`
  const clientToken = await generateClientTokenFromReadWriteToken({
    pathname,
    allowedContentTypes: [mime],
    maximumSizeInBytes: 100 * 1024 * 1024, // 100 MB
    addRandomSuffix: true,
  })
  res.status(201).json({ clientToken, pathname, contentType: mime })
})

/** Fallback direct upload for small videos (<= 4 MB). */
uploadsRouter.post('/video', requireMediaPermission, express.raw({ type: 'video/*', limit: '4mb' }), async (req, res) => {
  if (!configured()) throw new HttpError(503, 'storage_off', 'Media storage is not configured. Add a Vercel Blob store (BLOB_READ_WRITE_TOKEN).')
  const type = String(req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase()
  const ext = VIDEO_TYPES[type]
  if (!ext) throw new HttpError(415, 'bad_type', 'Use an MP4, WebM, MOV or OGG video')
  if (!Buffer.isBuffer(req.body) || !req.body.length) throw new HttpError(400, 'empty', 'The file is empty')
  const blob = await put(`staff/videos/${crypto.randomUUID()}.${ext}`, req.body, { access: 'public', contentType: type, addRandomSuffix: true })
  res.status(201).json({ url: blob.url })
})

const envQuota = (key: string, fallback: number) => {
  const n = Number(process.env[key])
  return Number.isFinite(n) && n > 0 ? n : fallback
}

async function measureBlobStorage(): Promise<StorageReport['blob']> {
  const totalBytes = envQuota('BLOB_QUOTA_BYTES', 1024 * 1024 * 1024) // 1 GB Vercel Blob Hobby plan
  const empty = {
    images: { count: 0, bytes: 0 },
    videos: { count: 0, bytes: 0 },
    other: { count: 0, bytes: 0 },
  }
  if (!configured()) {
    return {
      configured: false,
      usedBytes: 0,
      totalBytes,
      freeBytes: totalBytes,
      fileCount: 0,
      breakdown: empty,
      truncated: false,
      error: null,
    }
  }
  try {
    let cursor: string | undefined
    let pages = 0
    let usedBytes = 0
    let fileCount = 0
    let truncated = false
    const breakdown = {
      images: { count: 0, bytes: 0 },
      videos: { count: 0, bytes: 0 },
      other: { count: 0, bytes: 0 },
    }
    while (pages < 25) {
      const page = await list({ cursor, limit: 1000 })
      pages += 1
      for (const b of page.blobs) {
        const size = Number(b.size) || 0
        usedBytes += size
        fileCount += 1
        const p = b.pathname.toLowerCase()
        if (p.startsWith('staff/videos/') || /\.(mp4|webm|mov|ogv|m4v)$/.test(p)) {
          breakdown.videos.count += 1
          breakdown.videos.bytes += size
        } else if (p.startsWith('stock/') || /\.(webp|png|jpe?g|gif|avif)$/.test(p)) {
          breakdown.images.count += 1
          breakdown.images.bytes += size
        } else {
          breakdown.other.count += 1
          breakdown.other.bytes += size
        }
      }
      if (!page.hasMore || !page.cursor) break
      cursor = page.cursor
      if (pages === 25) truncated = true
    }
    return {
      configured: true,
      usedBytes,
      totalBytes,
      freeBytes: Math.max(0, totalBytes - usedBytes),
      fileCount,
      breakdown,
      truncated,
      error: null,
    }
  } catch (e) {
    return {
      configured: true,
      usedBytes: 0,
      totalBytes,
      freeBytes: totalBytes,
      fileCount: 0,
      breakdown: empty,
      truncated: false,
      error: (e as Error)?.message || 'Unable to read media storage usage',
    }
  }
}

async function measureDatabaseStorage(): Promise<StorageReport['database']> {
  const totalBytes = envQuota('DB_QUOTA_BYTES', 512 * 1024 * 1024) // 512 MB MongoDB Atlas M0 free tier
  try {
    const raw = (await prisma.$runCommandRaw({ dbStats: 1 })) as Record<string, unknown>
    const dataBytes = Number(raw.dataSize ?? 0) || 0
    const storageBytes = Number(raw.storageSize ?? 0) || 0
    const indexBytes = Number(raw.indexSize ?? 0) || 0
    const usedBytes = Math.max(dataBytes, storageBytes) + indexBytes
    return {
      available: true,
      usedBytes,
      dataBytes,
      indexBytes,
      totalBytes,
      freeBytes: Math.max(0, totalBytes - usedBytes),
      collections: Number(raw.collections ?? 0) || 0,
      documents: Number(raw.objects ?? 0) || 0,
      error: null,
    }
  } catch (e) {
    return {
      available: false,
      usedBytes: 0,
      dataBytes: 0,
      indexBytes: 0,
      totalBytes,
      freeBytes: totalBytes,
      collections: 0,
      documents: 0,
      error: (e as Error)?.message || 'Unable to read database storage stats',
    }
  }
}

uploadsRouter.get('/storage', async (_req, res) => {
  const [blob, database] = await Promise.all([measureBlobStorage(), measureDatabaseStorage()])
  const report: StorageReport = {
    checkedAt: new Date().toISOString(),
    blob,
    database,
  }
  res.setHeader('Cache-Control', 'no-store')
  res.json(report)
})

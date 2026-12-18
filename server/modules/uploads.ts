import express, { Router, type Request, type Response, type NextFunction } from 'express'
import crypto from 'node:crypto'
import { del, put } from '@vercel/blob'
import { generateClientTokenFromReadWriteToken } from '@vercel/blob/client'
import { z } from 'zod'
import { HttpError, parse } from '../http.js'
import { can } from '../middleware/auth.js'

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

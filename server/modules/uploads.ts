import express, { Router } from 'express'
import crypto from 'node:crypto'
import { del, put } from '@vercel/blob'
import { HttpError } from '../http.js'
import { requirePermission } from '../middleware/auth.js'

const TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' }
const configured = () => !!process.env.BLOB_READ_WRITE_TOKEN

/** Only files we stored are ever deleted; pasted third-party URLs are left alone. */
export const isOurBlob = (url: string) => /^https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\//i.test(url)

export async function deleteBlob(url: string | null | undefined) {
  if (!url || !isOurBlob(url) || !configured()) return
  await del(url).catch((e) => console.warn('[blob] delete failed', url, e?.message))
}

export const uploadsRouter = Router()

// The browser downscales first (max 1600px WebP), so files are well under Vercel's 4.5 MB body limit.
uploadsRouter.post('/image', requirePermission('stock.edit'), express.raw({ type: 'image/*', limit: '4mb' }), async (req, res) => {
  if (!configured()) throw new HttpError(503, 'storage_off', 'Image storage is not configured. Add a Vercel Blob store (BLOB_READ_WRITE_TOKEN).')
  const type = String(req.headers['content-type'] ?? '').split(';')[0]
  const ext = TYPES[type]
  if (!ext) throw new HttpError(415, 'bad_type', 'Use a JPEG, PNG, WebP or GIF image')
  if (!Buffer.isBuffer(req.body) || !req.body.length) throw new HttpError(400, 'empty', 'The file is empty')
  const blob = await put(`stock/${crypto.randomUUID()}.${ext}`, req.body, { access: 'public', contentType: type, addRandomSuffix: true })
  res.status(201).json({ url: blob.url })
})

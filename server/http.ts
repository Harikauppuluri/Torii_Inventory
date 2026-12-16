import type { ErrorRequestHandler, Request } from 'express'
import { z } from 'zod'
import { Prisma } from '@prisma/client'

export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string, public fields?: Record<string, string[]>) {
    super(message)
  }
}
export const notFound = (what = 'Resource') => new HttpError(404, 'not_found', `${what} not found`)
export const forbidden = (msg = 'You do not have permission to do this') => new HttpError(403, 'forbidden', msg)

/** Parse with zod; throws a 400 with per-field messages the client maps onto form inputs. */
export function parse<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const r = schema.safeParse(data)
  if (!r.success) {
    const { fieldErrors, formErrors } = z.flattenError(r.error)
    throw new HttpError(400, 'validation', formErrors[0] ?? 'Please fix the highlighted fields', fieldErrors as Record<string, string[]>)
  }
  return r.data
}
export const param = (req: Request, key: string) => String(req.params[key])

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message, fields: err.fields } })
    return
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      res.status(409).json({ error: { code: 'conflict', message: 'An entry with this name already exists' } })
      return
    }
    if (err.code === 'P2025') {
      res.status(404).json({ error: { code: 'not_found', message: 'Record not found' } })
      return
    }
  }
  if (err?.type === 'entity.too.large') {
    res.status(413).json({ error: { code: 'too_large', message: 'Request is too large' } })
    return
  }
  console.error(err)
  res.status(500).json({ error: { code: 'internal', message: 'Something went wrong. Please try again.' } })
}

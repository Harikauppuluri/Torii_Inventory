import { z } from 'zod'

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 chars'),
  JWT_REFRESH_SECRET: z.string().min(16).optional(), // ponytail: refresh tokens are opaque+hashed in DB, kept for future signed tokens
  ADMIN_NAME: z.string().default('Admin'),
  ADMIN_EMAIL: z.email(),
  ADMIN_PASSWORD: z.string().min(6),
  PORT: z.coerce.number().default(3001),
  NODE_ENV: z.string().default('development'),
})

const parsed = schema.safeParse(process.env)
if (!parsed.success) {
  console.error('Invalid environment:', z.flattenError(parsed.error).fieldErrors)
  throw new Error('Invalid environment variables')
}
export const env = parsed.data
export const isProd = env.NODE_ENV === 'production'

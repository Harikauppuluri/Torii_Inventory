import express from 'express'
import helmet from 'helmet'
import cookieParser from 'cookie-parser'
import { bootstrap } from './bootstrap.js'
import { errorHandler, notFound } from './http.js'
import { requireAuth } from './middleware/auth.js'
import { authRouter } from './modules/auth.js'
import { usersRouter, rolesRouter } from './modules/users.js'
import { configRouter, adminConfigRouter } from './modules/config.js'
import { stockRouter } from './modules/stock.js'
import { importRouter } from './modules/import.js'
import { shareAdminRouter, publicRouter } from './modules/share.js'
import { peopleRouter } from './modules/people.js'
import { activityRouter } from './modules/activity.js'
import { uploadsRouter } from './modules/uploads.js'
import { cleanup } from './maintenance.js'
import { requirePermission } from './middleware/auth.js'

export const app = express()
app.set('trust proxy', 1) // behind Vercel's proxy: real client IP for rate limits
app.disable('x-powered-by')
app.use(helmet())
app.use(express.json({ limit: '4mb' })) // under Vercel's 4.5 MB body cap; imports are chunked anyway
app.use(cookieParser())
app.use(async (_req, _res, next) => { await bootstrap(); next() })

const api = express.Router()
api.get('/health', (_req, res) => { res.json({ ok: true }) })
api.use('/auth', authRouter)
api.use('/public', publicRouter)
api.use(requireAuth) // everything below needs a signed-in user
api.use('/config', configRouter)
api.use('/admin', adminConfigRouter)
api.use('/users', usersRouter)
api.use('/roles', rolesRouter)
api.use('/stock', stockRouter)
api.use('/import', importRouter)
api.use('/share-links', shareAdminRouter)
api.use('/people', peopleRouter)
api.use('/activity', activityRouter)
api.use('/uploads', uploadsRouter)
// Manual / scheduled housekeeping (also runs automatically after sign-ins).
api.post('/maintenance/cleanup', requirePermission('settings.manage'), async (_req, res) => { res.json(await cleanup()) })
api.use(() => { throw notFound('Endpoint') })

app.use('/api', api)
app.use(errorHandler)

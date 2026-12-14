const jwt = require('jsonwebtoken');
const AdminUser = require('../models/AdminUser');

const getJwtSecret = () => {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET environment variable must be set in production');
  }
  return 'torii-dev-jwt-secret-change-me';
};

async function verifySessionUser(req) {
  let token = null;
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else if (req.headers.cookie) {
    const cookies = Object.fromEntries(
      req.headers.cookie.split(';').map((c) => {
        const idx = c.indexOf('=');
        return idx === -1 ? [c.trim(), ''] : [c.slice(0, idx).trim(), decodeURIComponent(c.slice(idx + 1))];
      })
    );
    token = cookies.torii_admin_token || null;
  }

  if (!token) {
    const err = new Error('Authentication required. Please log in.');
    err.statusCode = 401;
    throw err;
  }

  const decoded = jwt.verify(token, getJwtSecret());
  let user = await AdminUser.findById(decoded.sub).select('-passwordHash').lean();
  if (!user && decoded.email) {
    user = await AdminUser.findOne({ email: String(decoded.email).toLowerCase(), isActive: true })
      .select('-passwordHash')
      .lean();
  }

  if (!user || !user.isActive) {
    const err = new Error('User account is inactive or not found.');
    err.statusCode = 403;
    throw err;
  }

  return user;
}

async function requireAuth(req, res, next) {
  try {
    req.admin = await verifySessionUser(req);
    return next();
  } catch (err) {
    return res.status(err.statusCode || 401).json({
      error: err.statusCode ? err.message : 'Invalid or expired authentication token.',
    });
  }
}

async function requireAdmin(req, res, next) {
  try {
    const user = await verifySessionUser(req);
    if (!['admin', 'superadmin'].includes(user.role)) {
      return res.status(403).json({
        error: 'View-only normal user accounts cannot modify inventory or manage users.',
      });
    }
    req.admin = user;
    return next();
  } catch (err) {
    return res.status(err.statusCode || 401).json({
      error: err.statusCode ? err.message : 'Invalid or expired authentication token.',
    });
  }
}

module.exports = { requireAuth, requireAdmin, getJwtSecret };

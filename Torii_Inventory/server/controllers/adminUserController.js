const bcrypt = require('bcryptjs');
const AdminUser = require('../models/AdminUser');

exports.listUsers = async (req, res, next) => {
  try {
    const users = await AdminUser.find({})
      .select('-passwordHash')
      .sort({ createdAt: 1 })
      .lean();
    res.json({ users });
  } catch (err) {
    next(err);
  }
};

exports.createUser = async (req, res, next) => {
  try {
    const { name, email, password, role = 'user' } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Name is required.' });
    }
    if (!email || !String(email).trim()) {
      return res.status(400).json({ error: 'Email is required.' });
    }
    if (!password || String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }
    if (!['admin', 'user'].includes(role)) {
      return res.status(400).json({ error: 'Role must be "admin" or "user".' });
    }

    const cleanEmail = String(email).toLowerCase().trim();
    const existing = await AdminUser.findOne({ email: cleanEmail });
    if (existing) {
      return res.status(409).json({ error: 'A user with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(String(password), 12);
    const created = await AdminUser.create({
      name: String(name).trim(),
      email: cleanEmail,
      passwordHash,
      role,
      isActive: true,
    });

    res.status(201).json({
      message: `Created ${role === 'admin' ? 'Admin' : 'Normal User'} account for ${created.name}.`,
      user: {
        _id: created._id,
        name: created.name,
        email: created.email,
        role: created.role,
        isActive: created.isActive,
        createdAt: created.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
};

exports.updateUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, role, isActive, password } = req.body || {};

    const user = await AdminUser.findById(id);
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const isSelf = String(user._id) === String(req.admin._id);
    if (isSelf && (isActive === false || (role && !['admin', 'superadmin'].includes(role)))) {
      return res.status(400).json({
        error: 'You cannot disable or remove admin role from your own active account.',
      });
    }

    if (name !== undefined && String(name).trim()) user.name = String(name).trim();
    if (role !== undefined) {
      if (!['admin', 'user', 'superadmin'].includes(role)) {
        return res.status(400).json({ error: 'Invalid role.' });
      }
      if (user.role !== 'superadmin' || role === 'superadmin') {
        user.role = role;
      }
    }
    if (isActive !== undefined) user.isActive = Boolean(isActive);
    if (password !== undefined && String(password).length > 0) {
      if (String(password).length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters.' });
      }
      user.passwordHash = await bcrypt.hash(String(password), 12);
    }

    await user.save();

    res.json({
      message: `Updated user ${user.email}.`,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        createdAt: user.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
};

exports.deleteUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (String(id) === String(req.admin._id)) {
      return res.status(400).json({ error: 'You cannot delete your own active account.' });
    }
    const user = await AdminUser.findById(id);
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }
    if (user.role === 'superadmin') {
      return res.status(403).json({ error: 'Primary superadmin account cannot be deleted.' });
    }
    await AdminUser.deleteOne({ _id: id });
    res.json({ message: `Deleted user ${user.email}.` });
  } catch (err) {
    next(err);
  }
};

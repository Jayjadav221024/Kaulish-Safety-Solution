import bcrypt from 'bcryptjs';
import { User } from '../models/index.js';
import { HttpError } from '../middleware/index.js';
import { PERMISSIONS, ROLES, ROLE_PRESETS, cleanPermissions, effectivePermissions } from '../utils/permissions.js';

const toJSON = (u) => ({
  _id: u._id,
  name: u.name,
  email: u.email,
  phone: u.phone,
  role: u.role,
  permissions: effectivePermissions(u),
  isActive: u.isActive,
  lastLoginAt: u.lastLoginAt,
  createdAt: u.createdAt,
});

const activeAdminCount = (excludeId) =>
  User.countDocuments({ role: 'admin', isActive: true, ...(excludeId ? { _id: { $ne: excludeId } } : {}) });

function permissionsFor(role, list) {
  if (role === 'admin') return [];
  if (role === 'custom' || Array.isArray(list)) return cleanPermissions(list ?? ROLE_PRESETS[role] ?? []);
  return ROLE_PRESETS[role] || [];
}

export async function meta(req, res) {
  res.json({ permissions: PERMISSIONS, roles: ROLES, presets: ROLE_PRESETS });
}

export async function listUsers(req, res) {
  const users = await User.find().sort({ role: 1, name: 1 });
  res.json(users.map(toJSON));
}

export async function createUser(req, res) {
  const { name, email, phone = '', password, role = 'billing', permissions } = req.body || {};
  if (!name?.trim() || !email?.trim()) throw new HttpError(400, 'Name and email are required');
  if (!password || String(password).length < 6) throw new HttpError(400, 'Password must be at least 6 characters');
  if (!ROLES.includes(role)) throw new HttpError(400, 'Invalid role');
  if (await User.exists({ email: email.toLowerCase().trim() })) throw new HttpError(409, 'A user with this email already exists');

  const user = await User.create({
    name,
    email,
    phone,
    role,
    permissions: permissionsFor(role, permissions),
    password: await bcrypt.hash(password, 10),
    createdBy: req.user._id,
  });
  res.status(201).json(toJSON(user));
}

export async function updateUser(req, res) {
  const user = await User.findById(req.params.id);
  if (!user) throw new HttpError(404, 'User not found');
  const { name, email, phone, role, permissions, isActive } = req.body || {};
  const isSelf = String(user._id) === String(req.user._id);

  if (role !== undefined && !ROLES.includes(role)) throw new HttpError(400, 'Invalid role');
  const losingAdmin = user.role === 'admin' && ((role && role !== 'admin') || isActive === false);
  if (losingAdmin && (await activeAdminCount(user._id)) === 0) {
    throw new HttpError(400, 'There must be at least one active administrator');
  }
  if (isSelf && isActive === false) throw new HttpError(400, 'You cannot disable your own account');

  if (email && email.toLowerCase().trim() !== user.email) {
    if (await User.exists({ email: email.toLowerCase().trim(), _id: { $ne: user._id } })) {
      throw new HttpError(409, 'A user with this email already exists');
    }
    user.email = email;
  }
  if (name !== undefined) user.name = name;
  if (phone !== undefined) user.phone = phone;
  if (isActive !== undefined) user.isActive = !!isActive;
  if (role !== undefined || permissions !== undefined) {
    const newRole = role ?? user.role;
    user.role = newRole;
    user.permissions = permissionsFor(newRole, permissions);
  }
  await user.save();
  res.json(toJSON(user));
}

export async function resetPassword(req, res) {
  const user = await User.findById(req.params.id);
  if (!user) throw new HttpError(404, 'User not found');
  const { password } = req.body || {};
  if (!password || String(password).length < 6) throw new HttpError(400, 'Password must be at least 6 characters');
  user.password = await bcrypt.hash(password, 10);
  await user.save();
  res.json({ message: `Password reset for ${user.name}` });
}

export async function deleteUser(req, res) {
  const user = await User.findById(req.params.id);
  if (!user) throw new HttpError(404, 'User not found');
  if (String(user._id) === String(req.user._id)) throw new HttpError(400, 'You cannot delete your own account');
  if (user.role === 'admin' && (await activeAdminCount(user._id)) === 0) {
    throw new HttpError(400, 'There must be at least one active administrator');
  }
  await user.deleteOne();
  res.json({ message: 'User deleted' });
}

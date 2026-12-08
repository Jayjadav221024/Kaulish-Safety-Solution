import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { User } from '../models/index.js';
import { hasPermission } from '../utils/permissions.js';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new HttpError(401, 'Please log in to continue');

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    throw new HttpError(401, 'Your session has expired. Please log in again.');
  }
  const user = await User.findById(payload.id);
  if (!user) throw new HttpError(401, 'Account not found');
  if (!user.isActive) throw new HttpError(401, 'Your account has been disabled. Contact the administrator.');
  req.user = user;
  next();
}

/** Allows the request if the user has ANY of the given permissions. */
export const requirePermission = (...perms) => (req, res, next) => {
  if (!perms.some((p) => hasPermission(req.user, p))) {
    throw new HttpError(403, "You don't have access to do this. Ask your administrator.");
  }
  next();
};

export function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') throw new HttpError(403, 'Only administrators can do this');
  next();
}

export function assertPermission(user, perm) {
  if (!hasPermission(user, perm)) throw new HttpError(403, "You don't have access to do this. Ask your administrator.");
}

export function validateId(req, res, next) {
  for (const key of ['id', 'paymentId']) {
    if (req.params[key] && !mongoose.isValidObjectId(req.params[key])) {
      throw new HttpError(400, 'Invalid id');
    }
  }
  next();
}

export function notFound(req, res) {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  let status = err.status || 500;
  let message = err.message || 'Something went wrong';

  if (err instanceof mongoose.Error.ValidationError) {
    status = 400;
    message = Object.values(err.errors).map((e) => e.message).join(', ');
  } else if (err.code === 11000) {
    status = 409;
    message = `Duplicate value for ${Object.keys(err.keyValue || {}).join(', ')}`;
  } else if (err.type === 'entity.too.large') {
    status = 413;
    message = 'Upload is too large (max 5 MB)';
  }

  if (status >= 500) console.error(err);
  res.status(status).json({ message });
}

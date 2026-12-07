import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { PublicUser, UserRole } from '@findmyflat/shared';

const DEV_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

export interface AccessTokenPayload {
  sub: string;
  email: string;
  role: UserRole;
  name: string;
}

export function resolveJwtSecret(override?: string): string {
  return override || process.env.JWT_SECRET || DEV_FALLBACK_SECRET;
}

export function signAccessToken(user: Pick<PublicUser, 'id' | 'email' | 'role' | 'name'>, secret?: string): string {
  const payload: AccessTokenPayload = {
    sub: user.id,
    email: user.email,
    role: user.role,
    name: user.name,
  };
  return jwt.sign(payload, resolveJwtSecret(secret), { expiresIn: '15m' });
}

export function verifyAccessToken(token: string, secret?: string): AccessTokenPayload | null {
  try {
    const decoded = jwt.verify(token, resolveJwtSecret(secret));
    if (!decoded || typeof decoded === 'string') return null;
    if (typeof decoded.sub !== 'string' || typeof decoded.email !== 'string' || typeof decoded.role !== 'string') {
      return null;
    }
    return {
      sub: decoded.sub,
      email: decoded.email,
      role: decoded.role as UserRole,
      name: typeof decoded.name === 'string' ? decoded.name : '',
    };
  } catch {
    return null;
  }
}

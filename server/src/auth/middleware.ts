import type { NextFunction, Request, Response } from 'express';
import type { UserRole } from '@findmyflat/shared';
import { verifyAccessToken } from './jwt.js';

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: UserRole;
  name: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

function extractBearerToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  const token = auth.slice('Bearer '.length).trim();
  return token || null;
}

export function createAuthMiddleware(jwtSecret?: string) {
  const optionalAuth = (req: Request, _res: Response, next: NextFunction) => {
    const token = extractBearerToken(req);
    if (token) {
      const payload = verifyAccessToken(token, jwtSecret);
      if (payload) {
        req.user = {
          id: payload.sub,
          email: payload.email,
          role: payload.role,
          name: payload.name,
        };
      }
    }
    next();
  };

  const requireAuth = (req: Request, res: Response, next: NextFunction) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const payload = verifyAccessToken(token, jwtSecret);
    if (!payload) {
      res.status(401).json({ error: 'Invalid or expired access token' });
      return;
    }
    req.user = {
      id: payload.sub,
      email: payload.email,
      role: payload.role,
      name: payload.name,
    };
    next();
  };

  const requireRole = (...roles: UserRole[]) => {
    return (req: Request, res: Response, next: NextFunction) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      if (!roles.includes(req.user.role)) {
        res.status(403).json({ error: `Requires role: ${roles.join(' or ')}` });
        return;
      }
      next();
    };
  };

  return { optionalAuth, requireAuth, requireRole };
}

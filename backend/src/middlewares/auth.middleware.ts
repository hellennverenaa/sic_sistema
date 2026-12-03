import { NextFunction, Request, Response } from 'express';
import { AppDataSource } from '../config/data-source';
import { env } from '../config/env';
import { UserAccessScope, UserRole } from '../entities';

export interface AuthenticatedUser {
  authUserId: string;
  email: string;
  displayName: string;
  role: UserRole;
  factoryUnitId: number | null;
  brandId: number | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

interface DassAuthIdentity {
  authUserId: string;
  email: string;
  displayName: string;
}

async function verifyBearerToken(token: string): Promise<DassAuthIdentity | null> {
  if (!env.DASS_AUTH_URL) {
    return null;
  }

  const response = await fetch(`${env.DASS_AUTH_URL.replace(/\/$/, '')}/verify`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    return null;
  }

  const payload = (await response.json()) as Partial<{
    id: string;
    userId: string;
    sub: string;
    email: string;
    name: string;
    displayName: string;
  }>;

  const authUserId = payload.id ?? payload.userId ?? payload.sub;
  const email = payload.email;

  if (!authUserId || !email) {
    return null;
  }

  return {
    authUserId: String(authUserId),
    email: String(email),
    displayName: String(payload.displayName ?? payload.name ?? email),
  };
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (env.AUTH_MODE === 'mock') {
      req.user = {
        authUserId: 'mock-master',
        email: 'dev.master@dass.com.br',
        displayName: 'Dev Master (Mock)',
        role: UserRole.MASTER,
        factoryUnitId: null,
        brandId: null,
      };
      next();
      return;
    }

    let identity: DassAuthIdentity | null = null;

    const gatewayUserId = req.header('x-user-id');
    const gatewayUserEmail = req.header('x-user-email');
    const gatewayUserName = req.header('x-user-name');

    if (gatewayUserId && gatewayUserEmail) {
      identity = {
        authUserId: gatewayUserId,
        email: gatewayUserEmail,
        displayName: gatewayUserName ?? gatewayUserEmail,
      };
    } else {
      const authHeader = req.header('authorization');
      if (authHeader?.startsWith('Bearer ')) {
        const token = authHeader.slice('Bearer '.length).trim();
        identity = await verifyBearerToken(token);
      }
    }

    if (!identity) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const scopeRepo = AppDataSource.getRepository(UserAccessScope);
    const scope =
      (await scopeRepo.findOne({
        where: { authUserId: identity.authUserId, active: true },
      })) ??
      (await scopeRepo.findOne({
        where: { email: identity.email, active: true },
      }));

    if (!scope) {
      res.status(403).json({
        error: 'User does not have an active SIC access scope',
      });
      return;
    }

    req.user = {
      authUserId: identity.authUserId,
      email: identity.email,
      displayName: scope.displayName || identity.displayName,
      role: scope.role,
      factoryUnitId: scope.factoryUnitId,
      brandId: scope.brandId,
    };

    next();
  } catch (error) {
    next(error);
  }
}

export function requireRole(...roles: Array<UserRole | UserRole[]>) {
  const allowedRoles = roles.flat();
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({ error: 'Insufficient permissions' });
      return;
    }

    next();
  };
}

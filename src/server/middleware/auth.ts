import { Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../../lib/firebase-admin.ts';
import { db } from '../../db/index.ts';
import { roles, users } from '../../db/schema.ts';

export interface AuthenticatedUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  phone: string;
  role: string;
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
}

const DEFAULT_ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'abrhamxi57@gmail.com').toLowerCase();

async function ensureRoleId(roleName: 'CUSTOMER' | 'ADMIN' | 'MODEL_OPERATOR'): Promise<number> {
  const existing = await db.select().from(roles).where(eq(roles.name, roleName)).limit(1);
  if (existing.length > 0) return existing[0].id;

  const inserted = await db
    .insert(roles)
    .values({
      name: roleName,
      description:
        roleName === 'ADMIN'
          ? 'Platform administrator with catalog, order, and 3D governance permissions'
          : roleName === 'MODEL_OPERATOR'
            ? '3D reconstruction pipeline operator'
            : 'Storefront customer account',
    })
    .onConflictDoNothing()
    .returning();

  if (inserted.length > 0) return inserted[0].id;
  const fallback = await db.select().from(roles).where(eq(roles.name, roleName)).limit(1);
  return fallback[0].id;
}

export async function syncFirebaseUserToDb(
  uid: string,
  email: string,
  displayName?: string
): Promise<AuthenticatedUser> {
  try {
    const normalizedEmail = email.toLowerCase();
    const desiredRole = normalizedEmail === DEFAULT_ADMIN_EMAIL ? 'ADMIN' : 'CUSTOMER';
    const roleId = await ensureRoleId(desiredRole);

    const existing = await db
      .select({
        id: users.id,
        uid: users.uid,
        email: users.email,
        fullName: users.fullName,
        phone: users.phone,
        roleId: users.roleId,
        roleName: roles.name,
      })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(eq(users.uid, uid))
      .limit(1);

    if (existing.length > 0) {
      const u = existing[0];
      // Promote configured owner email to ADMIN if needed
      if (normalizedEmail === DEFAULT_ADMIN_EMAIL && u.roleName !== 'ADMIN') {
        const adminRoleId = await ensureRoleId('ADMIN');
        await db.update(users).set({ roleId: adminRoleId, updatedAt: new Date() }).where(eq(users.id, u.id));
        return {
          id: u.id,
          uid: u.uid,
          email: u.email,
          fullName: u.fullName,
          phone: u.phone,
          role: 'ADMIN',
        };
      }
      return {
        id: u.id,
        uid: u.uid,
        email: u.email,
        fullName: u.fullName,
        phone: u.phone,
        role: u.roleName,
      };
    }

    const upserted = await db
      .insert(users)
      .values({
        uid,
        email: normalizedEmail,
        fullName: displayName || normalizedEmail.split('@')[0],
        roleId,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email: normalizedEmail, updatedAt: new Date() },
      })
      .returning();

    const row = upserted[0];
    const roleRow = await db.select().from(roles).where(eq(roles.id, row.roleId)).limit(1);

    return {
      id: row.id,
      uid: row.uid,
      email: row.email,
      fullName: row.fullName,
      phone: row.phone,
      role: roleRow[0]?.name || desiredRole,
    };
  } catch (error) {
    console.error('Failed to synchronize Firebase user to PostgreSQL:', error);
    throw new Error('User account synchronization failed.', { cause: error });
  }
}

export async function optionalAuth(req: AuthRequest, _res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return next();

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (decoded.uid && decoded.email) {
      req.authUser = await syncFirebaseUserToDb(decoded.uid, decoded.email, decoded.name);
    }
  } catch {
    // Optional auth ignores invalid tokens and proceeds anonymously
  }
  return next();
}

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({ error: 'Missing bearer token.' });
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.uid || !decoded.email) {
      return res.status(401).json({ error: 'Invalid user token payload.' });
    }
    req.authUser = await syncFirebaseUserToDb(decoded.uid, decoded.email, decoded.name);
    return next();
  } catch (error) {
    console.error('Token verification failed:', error);
    return res.status(401).json({ error: 'Invalid or expired authentication session.' });
  }
}

export function requireRole(...allowedRoles: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      return res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
      });
    }
    return next();
  };
}

export const requireAdmin = requireRole('ADMIN', 'MODEL_OPERATOR');

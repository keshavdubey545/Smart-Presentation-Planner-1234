import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type Database from 'better-sqlite3';
import { createUserRepository } from '../repositories/userRepo.ts';
import { createPresentationRepository } from '../repositories/presentationRepo.ts';
import { createSlideRepository } from '../repositories/slideRepo.ts';
import { sendError } from './errorHandler.ts';
import type { Presentation, Slide, User } from '../../shared/types.ts';

export const AUTH_COOKIE_NAME = 'spp_token';

// Process-scoped fallback secret when JWT_SECRET is not provided in env
const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getJwtSecret(): string {
  const envSecret = process.env.JWT_SECRET?.trim();
  return envSecret && envSecret.length >= 16 ? envSecret : EPHEMERAL_FALLBACK_SECRET;
}

export function isDemoMode(): boolean {
  return process.env.DEMO_MODE === 'true';
}

export function signAuthToken(user: User): string {
  return jwt.sign({ sub: user.id, email: user.email, name: user.name }, getJwtSecret(), {
    expiresIn: '7d',
  });
}

export function verifyAuthTokenUserId(token: string): number | null {
  try {
    const payload = jwt.verify(token, getJwtSecret()) as unknown as { sub?: number };
    const userId = typeof payload.sub === 'number' ? payload.sub : Number(payload.sub);
    return Number.isInteger(userId) && userId > 0 ? userId : null;
  } catch {
    return null;
  }
}

export function setAuthCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: isHttps ? 'none' : 'lax',
    secure: Boolean(isHttps || process.env.NODE_ENV === 'production'),
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

export function clearAuthCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: isHttps ? 'none' : 'lax',
    secure: Boolean(isHttps || process.env.NODE_ENV === 'production'),
    path: '/',
  });
}

export interface AuthedRequest extends Request {
  user?: User;
  presentation?: Presentation;
  slide?: Slide;
}

export function parsePositiveIntId(raw: unknown): number | null {
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) return null;
  const num = Number(raw);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

export function createAuthMiddleware(db: Database.Database) {
  const userRepo = createUserRepository(db);
  const presRepo = createPresentationRepository(db);
  const slideRepo = createSlideRepository(db);

  function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
    const token = req.cookies?.[AUTH_COOKIE_NAME];
    if (!token || typeof token !== 'string') {
      sendError(res, 401, 'unauthorized', 'Authentication required. Please log in.', null);
      return;
    }

    const userId = verifyAuthTokenUserId(token);
    if (!userId) {
      sendError(res, 401, 'unauthorized', 'Invalid or expired session. Please log in again.', null);
      return;
    }

    const user = userRepo.findById(userId);
    if (!user) {
      sendError(res, 401, 'unauthorized', 'Account session no longer exists.', null);
      return;
    }
    req.user = user;
    next();
  }

  function requirePresentationOwner(req: AuthedRequest, res: Response, next: NextFunction): void {
    const id = parsePositiveIntId(req.params.id);
    if (!id) {
      sendError(res, 404, 'not_found', 'Presentation not found.', null);
      return;
    }
    const presentation = presRepo.findById(id);
    if (!presentation) {
      sendError(res, 404, 'not_found', 'Presentation not found.', null);
      return;
    }
    if (!req.user || presentation.owner_id !== req.user.id) {
      sendError(res, 403, 'forbidden', 'You do not have permission to access this presentation.', null);
      return;
    }
    req.presentation = presentation;
    next();
  }

  function requireSlideOwner(req: AuthedRequest, res: Response, next: NextFunction): void {
    const id = parsePositiveIntId(req.params.id);
    if (!id) {
      sendError(res, 404, 'not_found', 'Slide not found.', null);
      return;
    }
    const slide = slideRepo.findById(id);
    if (!slide || !slide.presentation_id) {
      sendError(res, 404, 'not_found', 'Slide not found.', null);
      return;
    }
    const presentation = presRepo.findById(slide.presentation_id);
    if (!presentation) {
      sendError(res, 404, 'not_found', 'Presentation not found.', null);
      return;
    }
    if (!req.user || presentation.owner_id !== req.user.id) {
      sendError(res, 403, 'forbidden', 'You do not have permission to modify this slide.', null);
      return;
    }
    req.slide = slide;
    req.presentation = presentation;
    next();
  }

  return { requireAuth, requirePresentationOwner, requireSlideOwner };
}

import express from 'express';
import bcrypt from 'bcryptjs';
import type Database from 'better-sqlite3';
import { createUserRepository } from '../repositories/userRepo.ts';
import {
  clearAuthCookie,
  isDemoMode,
  setAuthCookie,
  signAuthToken,
  type AuthedRequest,
} from '../middleware/auth.ts';
import { sendError } from '../middleware/errorHandler.ts';
import { validateLogin, validateRegistration } from '../../shared/validation.ts';
import { DEMO_USERS } from '../db/seed.ts';

export function createAuthRouter(
  db: Database.Database,
  requireAuth: express.RequestHandler,
  authLimiter: express.RequestHandler
) {
  const router = express.Router();
  const userRepo = createUserRepository(db);

  router.post('/register', authLimiter, (req, res) => {
    const check = validateRegistration(req.body);
    if (!check.ok) {
      sendError(res, 400, check.failure.error, check.failure.message, check.failure.field);
      return;
    }

    const existing = userRepo.findByEmail(check.data.email);
    if (existing) {
      sendError(
        res,
        400,
        'email_exists',
        'An account with this email already exists.',
        'email'
      );
      return;
    }

    const hash = bcrypt.hashSync(check.data.password, 10);
    const user = userRepo.create(check.data.name, check.data.email, hash);
    const token = signAuthToken(user);
    setAuthCookie(req, res, token);
    res.status(201).json({ user });
  });

  router.post('/login', authLimiter, (req, res) => {
    const check = validateLogin(req.body);
    if (!check.ok) {
      sendError(res, 400, check.failure.error, check.failure.message, check.failure.field);
      return;
    }

    const userRow = userRepo.findByEmail(check.data.email);
    if (!userRow || !bcrypt.compareSync(check.data.password, userRow.password_hash)) {
      sendError(
        res,
        401,
        'invalid_credentials',
        'Invalid email or password.',
        null
      );
      return;
    }

    const user = { id: userRow.id, name: userRow.name, email: userRow.email };
    const token = signAuthToken(user);
    setAuthCookie(req, res, token);
    res.json({ user });
  });

  router.post('/demo-login', authLimiter, (req, res) => {
    if (!isDemoMode()) {
      sendError(
        res,
        403,
        'demo_disabled',
        'Demo accounts are disabled when DEMO_MODE is false.',
        null
      );
      return;
    }

    const emailInput = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const allowedDemo = DEMO_USERS.find((u) => u.email === emailInput);
    if (!allowedDemo) {
      sendError(res, 400, 'validation_error', 'Please select a valid demo account.', 'email');
      return;
    }

    const userRow = userRepo.findByEmail(allowedDemo.email);
    if (!userRow) {
      sendError(
        res,
        404,
        'not_found',
        'Demo user has not been seeded yet. Run npm run seed.',
        null
      );
      return;
    }

    const user = { id: userRow.id, name: userRow.name, email: userRow.email };
    const token = signAuthToken(user);
    setAuthCookie(req, res, token);
    res.json({ user });
  });

  router.post('/logout', (req, res) => {
    clearAuthCookie(req, res);
    res.json({ ok: true });
  });

  router.get('/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: req.user });
  });

  return router;
}

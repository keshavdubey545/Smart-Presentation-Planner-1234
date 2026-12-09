import express from 'express';
import type Database from 'better-sqlite3';
import { createPresentationRepository } from '../repositories/presentationRepo.ts';
import { createSlideRepository } from '../repositories/slideRepo.ts';
import type { AuthedRequest } from '../middleware/auth.ts';
import { sendError } from '../middleware/errorHandler.ts';
import {
  getMaxSlides,
  validatePresentation,
  validateSlideInput,
  validateSlidesBulk,
} from '../../shared/validation.ts';
import { autoDistributeTime, scaleSeconds } from '../../shared/timeUtils.ts';
import { suggestOutline } from '../services/suggestService.ts';
import {
  buildExportJson,
  buildExportMarkdown,
  buildExportText,
} from '../services/exportService.ts';

export function createPresentationsRouter(
  db: Database.Database,
  requireAuth: express.RequestHandler,
  requirePresentationOwner: express.RequestHandler,
  suggestLimiter: express.RequestHandler
) {
  const router = express.Router();
  const presRepo = createPresentationRepository(db);
  const slideRepo = createSlideRepository(db);

  router.use(requireAuth);

  // GET /api/presentations?limit=&offset=
  router.get('/', (req: AuthedRequest, res) => {
    const rawLimit = Number(req.query.limit ?? 50);
    const rawOffset = Number(req.query.offset ?? 0);
    const limit = Number.isInteger(rawLimit) && rawLimit >= 1 && rawLimit <= 100 ? rawLimit : 50;
    const offset = Number.isInteger(rawOffset) && rawOffset >= 0 ? rawOffset : 0;

    const { presentations, total } = presRepo.listByOwner(req.user!.id, limit, offset);
    res.json({ presentations, total, limit, offset });
  });

  // POST /api/presentations
  router.post('/', (req: AuthedRequest, res) => {
    const check = validatePresentation(req.body);
    if (!check.ok) {
      sendError(res, 400, check.failure.error, check.failure.message, check.failure.field);
      return;
    }

    const currentCount = presRepo.countByOwner(req.user!.id);
    if (currentCount >= 100) {
      sendError(
        res,
        400,
        'limit_exceeded',
        'Maximum limit of 100 presentations per user reached.',
        'topic'
      );
      return;
    }

    const presentation = presRepo.create(req.user!.id, check.data);
    res.status(201).json({ presentation });
  });

  // GET /api/presentations/:id
  router.get('/:id', requirePresentationOwner, (req: AuthedRequest, res) => {
    const slides = slideRepo.listByPresentation(req.presentation!.id);
    res.json({ presentation: req.presentation, slides });
  });

  // PUT /api/presentations/:id
  router.put('/:id', requirePresentationOwner, (req: AuthedRequest, res) => {
    const check = validatePresentation(req.body);
    if (!check.ok) {
      sendError(res, 400, check.failure.error, check.failure.message, check.failure.field);
      return;
    }

    // Intentionally does NOT modify existing slides automatically
    const updated = presRepo.update(req.presentation!.id, check.data);
    res.json({ presentation: updated });
  });

  // DELETE /api/presentations/:id
  router.delete('/:id', requirePresentationOwner, (req: AuthedRequest, res) => {
    presRepo.remove(req.presentation!.id);
    res.json({ ok: true });
  });

  // POST /api/presentations/:id/duplicate
  router.post('/:id/duplicate', requirePresentationOwner, (req: AuthedRequest, res) => {
    const currentCount = presRepo.countByOwner(req.user!.id);
    if (currentCount >= 100) {
      sendError(
        res,
        400,
        'limit_exceeded',
        'Maximum limit of 100 presentations per user reached.',
        null
      );
      return;
    }

    const duplicated = presRepo.duplicate(req.presentation!.id, req.user!.id);
    if (!duplicated) {
      sendError(res, 404, 'not_found', 'Presentation not found.', null);
      return;
    }
    res.status(201).json({ presentation: duplicated });
  });

  // GET /api/presentations/:id/slides
  router.get('/:id/slides', requirePresentationOwner, (req: AuthedRequest, res) => {
    const slides = slideRepo.listByPresentation(req.presentation!.id);
    res.json({ slides });
  });

  // POST /api/presentations/:id/slides
  router.post('/:id/slides', requirePresentationOwner, (req: AuthedRequest, res) => {
    const presentation = req.presentation!;
    const currentCount = slideRepo.countByPresentation(presentation.id);
    const maxSlides = getMaxSlides(presentation.duration_minutes);
    if (currentCount >= maxSlides) {
      sendError(
        res,
        400,
        'validation_error',
        `Cannot add more slides: a ${presentation.duration_minutes}-minute plan allows at most ${maxSlides} slides.`,
        'slides'
      );
      return;
    }

    const check = validateSlideInput(req.body);
    if (!check.ok) {
      sendError(res, 400, check.failure.error, check.failure.message, check.failure.field);
      return;
    }

    const slide = slideRepo.create(presentation.id, check.data);
    const slides = slideRepo.listByPresentation(presentation.id);
    res.status(201).json({ slide, slides });
  });

  // PUT /api/presentations/:id/slides/reorder
  router.put('/:id/slides/reorder', requirePresentationOwner, (req: AuthedRequest, res) => {
    const presentation = req.presentation!;
    const rawIds = req.body?.orderedIds ?? req.body?.slideIds;
    if (!Array.isArray(rawIds)) {
      sendError(res, 400, 'validation_error', 'orderedIds must be an array of slide IDs.', 'slides');
      return;
    }

    const existingSlides = slideRepo.listByPresentation(presentation.id);
    const existingIds = existingSlides.map((s) => s.id!);

    if (rawIds.length !== existingIds.length) {
      sendError(
        res,
        400,
        'validation_error',
        'orderedIds must include every slide in this presentation.',
        'slides'
      );
      return;
    }

    const parsedIds: number[] = [];
    const seen = new Set<number>();
    const existingSet = new Set<number>(existingIds);

    for (const rawId of rawIds) {
      if (typeof rawId !== 'number' || !Number.isInteger(rawId) || !existingSet.has(rawId) || seen.has(rawId)) {
        sendError(
          res,
          400,
          'validation_error',
          'orderedIds must contain each valid slide ID exactly once.',
          'slides'
        );
        return;
      }
      seen.add(rawId);
      parsedIds.push(rawId);
    }

    const slides = slideRepo.reorder(presentation.id, parsedIds);
    res.json({ slides });
  });

  // PUT /api/presentations/:id/slides/bulk
  router.put('/:id/slides/bulk', requirePresentationOwner, (req: AuthedRequest, res) => {
    const presentation = req.presentation!;
    const check = validateSlidesBulk(req.body?.slides, presentation.duration_minutes);
    if (!check.ok) {
      sendError(res, 400, check.failure.error, check.failure.message, check.failure.field);
      return;
    }

    const slides = slideRepo.replaceAllBulk(presentation.id, check.data);
    res.json({ slides });
  });

  // POST /api/presentations/:id/autofix?mode=trim|distribute
  router.post('/:id/autofix', requirePresentationOwner, (req: AuthedRequest, res) => {
    const presentation = req.presentation!;
    const mode = String(req.query.mode ?? 'trim');
    if (mode !== 'trim' && mode !== 'distribute') {
      sendError(res, 400, 'validation_error', 'mode must be "trim" or "distribute".', 'mode');
      return;
    }

    const slides = slideRepo.listByPresentation(presentation.id);
    if (slides.length === 0) {
      res.json({ slides: [] });
      return;
    }

    const budget = presentation.duration_minutes * 60;
    if (slides.length * 5 > budget) {
      const maxAllowed = Math.floor(budget / 5);
      sendError(
        res,
        400,
        'validation_error',
        `Cannot fit ${slides.length} slides into ${presentation.duration_minutes} minute(s) (max ${maxAllowed} slides at 5s minimum each). Remove slides or increase duration.`,
        'slides'
      );
      return;
    }

    let nextSlides = slides;
    if (mode === 'trim') {
      nextSlides = scaleSeconds(slides, presentation.duration_minutes);
    } else {
      const dist = autoDistributeTime(slides, presentation.duration_minutes);
      if (!dist.ok) {
        sendError(res, 400, 'validation_error', dist.message, 'slides');
        return;
      }
      nextSlides = dist.slides;
    }

    const saved = slideRepo.replaceAllBulk(presentation.id, nextSlides);
    res.json({ slides: saved });
  });

  // POST /api/presentations/:id/suggest
  router.post('/:id/suggest', requirePresentationOwner, suggestLimiter, async (req: AuthedRequest, res, next) => {
    try {
      const presentation = req.presentation!;
      const result = await suggestOutline(
        presentation.topic,
        presentation.audience,
        presentation.duration_minutes
      );
      // Intentionally does NOT write to the DB
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // GET /api/presentations/:id/export?format=json|md|txt
  router.get('/:id/export', requirePresentationOwner, (req: AuthedRequest, res) => {
    const presentation = req.presentation!;
    const format = String(req.query.format ?? 'json').toLowerCase();
    const slides = slideRepo.listByPresentation(presentation.id);
    const safeSlug =
      presentation.topic
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || `presentation-${presentation.id}`;

    if (format === 'json') {
      const payload = buildExportJson(presentation, slides);
      if (req.query.download === '1') {
        res.setHeader('Content-Disposition', `attachment; filename="${safeSlug}.json"`);
      }
      res.json(payload);
      return;
    }

    if (format === 'md' || format === 'markdown') {
      const md = buildExportMarkdown(presentation, slides);
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      if (req.query.download === '1') {
        res.setHeader('Content-Disposition', `attachment; filename="${safeSlug}.md"`);
      }
      res.send(md);
      return;
    }

    if (format === 'txt' || format === 'text') {
      const txt = buildExportText(presentation, slides);
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      if (req.query.download === '1') {
        res.setHeader('Content-Disposition', `attachment; filename="${safeSlug}.txt"`);
      }
      res.send(txt);
      return;
    }

    sendError(res, 400, 'validation_error', 'Unsupported export format. Use json, md, or txt.', 'format');
  });

  return router;
}

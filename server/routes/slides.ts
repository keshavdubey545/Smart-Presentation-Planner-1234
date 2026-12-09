import express from 'express';
import type Database from 'better-sqlite3';
import { createSlideRepository } from '../repositories/slideRepo.ts';
import type { AuthedRequest } from '../middleware/auth.ts';
import { sendError } from '../middleware/errorHandler.ts';
import { getMaxSlides, validateSlideInput } from '../../shared/validation.ts';

export function createSlidesRouter(
  db: Database.Database,
  requireAuth: express.RequestHandler,
  requireSlideOwner: express.RequestHandler
) {
  const router = express.Router();
  const slideRepo = createSlideRepository(db);

  router.use(requireAuth);

  // PUT /api/slides/:id
  router.put('/:id', requireSlideOwner, (req: AuthedRequest, res) => {
    const check = validateSlideInput(req.body);
    if (!check.ok) {
      sendError(res, 400, check.failure.error, check.failure.message, check.failure.field);
      return;
    }

    const slide = slideRepo.update(req.slide!.id!, check.data);
    res.json({ slide });
  });

  // DELETE /api/slides/:id
  router.delete('/:id', requireSlideOwner, (req: AuthedRequest, res) => {
    const result = slideRepo.remove(req.slide!.id!);
    if (!result.deleted) {
      sendError(res, 404, 'not_found', 'Slide not found.', null);
      return;
    }
    res.json({ ok: true, slides: result.slides });
  });

  // POST /api/slides/:id/duplicate
  router.post('/:id/duplicate', requireSlideOwner, (req: AuthedRequest, res) => {
    const presentation = req.presentation!;
    const currentCount = slideRepo.countByPresentation(presentation.id);
    const maxSlides = getMaxSlides(presentation.duration_minutes);
    if (currentCount >= maxSlides) {
      sendError(
        res,
        400,
        'validation_error',
        `Cannot duplicate slide: a ${presentation.duration_minutes}-minute plan allows at most ${maxSlides} slides.`,
        'slides'
      );
      return;
    }

    const slide = slideRepo.duplicate(req.slide!.id!);
    if (!slide) {
      sendError(res, 404, 'not_found', 'Slide not found.', null);
      return;
    }
    const slides = slideRepo.listByPresentation(presentation.id);
    res.status(201).json({ slide, slides });
  });

  return router;
}

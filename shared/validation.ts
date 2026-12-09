import type { Slide } from './types.ts';

export interface ValidationFailure {
  error: 'validation_error';
  field: string;
  message: string;
}

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; failure: ValidationFailure };

/**
 * Strips ASCII control characters while optionally preserving newlines/tabs for multi-line notes.
 */
export function stripControlChars(input: string, allowNewlines = false): string {
  if (allowNewlines) {
    // Strip everything in 0x00-0x1F and 0x7F except \t (0x09) and \n (0x0A)
    return input.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
  }
  return input.replace(/[\x00-\x1F\x7F]/g, ' ');
}

export function cleanText(value: unknown, allowNewlines = false): string {
  if (typeof value !== 'string') return '';
  return stripControlChars(value, allowNewlines).trim();
}

/**
 * Validates raw JSON duration_minutes strictly.
 * Accepts only a JSON integer or an ASCII digits-only string (e.g. "45").
 * Rejects 0, negatives, decimals (2.5), "", null, "abc", "1e2", whitespace, NaN, Infinity.
 */
export function parseRawWholeNumber(raw: unknown): number | null {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || !Number.isInteger(raw)) return null;
    return raw;
  }
  if (typeof raw === 'string') {
    if (!/^\d+$/.test(raw)) return null;
    const parsed = Number(raw);
    if (!Number.isSafeInteger(parsed)) return null;
    return parsed;
  }
  return null;
}

export function getMaxSlides(durationMinutes: number): number {
  return Math.min(60, Math.floor((durationMinutes * 60) / 5));
}

export function validateRegistration(raw: unknown): ValidationResult<{
  name: string;
  email: string;
  password: string;
}> {
  if (!raw || typeof raw !== 'object') {
    return {
      ok: false,
      failure: { error: 'validation_error', field: 'name', message: 'Invalid registration payload.' },
    };
  }
  const obj = raw as Record<string, unknown>;
  const name = cleanText(obj.name);
  if (name.length < 1 || name.length > 60) {
    return {
      ok: false,
      failure: {
        error: 'validation_error',
        field: 'name',
        message: 'Name must be between 1 and 60 characters.',
      },
    };
  }

  const emailRaw = typeof obj.email === 'string' ? stripControlChars(obj.email).trim().toLowerCase() : '';
  if (!emailRaw || emailRaw.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw)) {
    return {
      ok: false,
      failure: {
        error: 'validation_error',
        field: 'email',
        message: 'Please enter a valid email address.',
      },
    };
  }

  const password = typeof obj.password === 'string' ? obj.password : '';
  if (password.length < 8 || password.length > 200) {
    return {
      ok: false,
      failure: {
        error: 'validation_error',
        field: 'password',
        message: 'Password must be at least 8 characters.',
      },
    };
  }

  return { ok: true, data: { name, email: emailRaw, password } };
}

export function validateLogin(raw: unknown): ValidationResult<{ email: string; password: string }> {
  if (!raw || typeof raw !== 'object') {
    return {
      ok: false,
      failure: { error: 'validation_error', field: 'email', message: 'Invalid login payload.' },
    };
  }
  const obj = raw as Record<string, unknown>;
  const email = typeof obj.email === 'string' ? stripControlChars(obj.email).trim().toLowerCase() : '';
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return {
      ok: false,
      failure: { error: 'validation_error', field: 'email', message: 'Please enter a valid email address.' },
    };
  }
  const password = typeof obj.password === 'string' ? obj.password : '';
  if (!password) {
    return {
      ok: false,
      failure: { error: 'validation_error', field: 'password', message: 'Password is required.' },
    };
  }
  return { ok: true, data: { email, password } };
}

export function validatePresentation(raw: unknown): ValidationResult<{
  topic: string;
  audience: string;
  duration_minutes: number;
}> {
  if (!raw || typeof raw !== 'object') {
    return {
      ok: false,
      failure: { error: 'validation_error', field: 'topic', message: 'Invalid presentation data.' },
    };
  }
  const obj = raw as Record<string, unknown>;
  const topic = cleanText(obj.topic);
  if (topic.length < 3 || topic.length > 120) {
    return {
      ok: false,
      failure: {
        error: 'validation_error',
        field: 'topic',
        message: 'Topic must be between 3 and 120 characters.',
      },
    };
  }

  const audience = cleanText(obj.audience);
  if (audience.length < 1 || audience.length > 120) {
    return {
      ok: false,
      failure: {
        error: 'validation_error',
        field: 'audience',
        message: 'Audience is required (1 to 120 characters).',
      },
    };
  }

  const duration = parseRawWholeNumber(obj.duration_minutes);
  if (duration === null || duration < 1 || duration > 240) {
    return {
      ok: false,
      failure: {
        error: 'validation_error',
        field: 'duration_minutes',
        message: 'Duration must be a whole number from 1 to 240 minutes.',
      },
    };
  }

  return {
    ok: true,
    data: { topic, audience, duration_minutes: duration },
  };
}

export function validateSlideInput(
  raw: unknown,
  slideIndexForError?: number
): ValidationResult<{
  id?: number;
  title: string;
  bullets: string[];
  notes: string;
  seconds: number;
  presenter: string;
}> {
  const prefix = slideIndexForError !== undefined ? `Slide ${slideIndexForError + 1}: ` : '';
  if (!raw || typeof raw !== 'object') {
    return {
      ok: false,
      failure: { error: 'validation_error', field: 'title', message: `${prefix}Invalid slide data.` },
    };
  }
  const obj = raw as Record<string, unknown>;

  const title = cleanText(obj.title);
  if (title.length < 1 || title.length > 120) {
    return {
      ok: false,
      failure: {
        error: 'validation_error',
        field: 'title',
        message: `${prefix}Slide title must be between 1 and 120 characters.`,
      },
    };
  }

  if (obj.bullets !== undefined && !Array.isArray(obj.bullets)) {
    return {
      ok: false,
      failure: {
        error: 'validation_error',
        field: 'bullets',
        message: `${prefix}Bullets must be a list of text items.`,
      },
    };
  }
  const rawBullets = Array.isArray(obj.bullets) ? obj.bullets : [];
  if (rawBullets.length > 12) {
    return {
      ok: false,
      failure: {
        error: 'validation_error',
        field: 'bullets',
        message: `${prefix}Each slide can have at most 12 bullets.`,
      },
    };
  }

  const bullets: string[] = [];
  for (let i = 0; i < rawBullets.length; i++) {
    if (typeof rawBullets[i] !== 'string') {
      return {
        ok: false,
        failure: {
          error: 'validation_error',
          field: 'bullets',
          message: `${prefix}Bullet ${i + 1} must be text.`,
        },
      };
    }
    const cleaned = cleanText(rawBullets[i]);
    if (cleaned.length < 1 || cleaned.length > 200) {
      return {
        ok: false,
        failure: {
          error: 'validation_error',
          field: 'bullets',
          message: `${prefix}Bullet ${i + 1} must be 1 to 200 characters.`,
        },
      };
    }
    bullets.push(cleaned);
  }

  const notes = obj.notes === undefined || obj.notes === null ? '' : cleanText(obj.notes, true);
  if (typeof obj.notes !== 'undefined' && obj.notes !== null && typeof obj.notes !== 'string') {
    return {
      ok: false,
      failure: { error: 'validation_error', field: 'notes', message: `${prefix}Notes must be text.` },
    };
  }
  if (notes.length > 2000) {
    return {
      ok: false,
      failure: {
        error: 'validation_error',
        field: 'notes',
        message: `${prefix}Notes cannot exceed 2000 characters.`,
      },
    };
  }

  const presenter =
    obj.presenter === undefined || obj.presenter === null ? '' : cleanText(obj.presenter);
  if (
    typeof obj.presenter !== 'undefined' &&
    obj.presenter !== null &&
    typeof obj.presenter !== 'string'
  ) {
    return {
      ok: false,
      failure: {
        error: 'validation_error',
        field: 'presenter',
        message: `${prefix}Presenter must be text.`,
      },
    };
  }
  if (presenter.length > 60) {
    return {
      ok: false,
      failure: {
        error: 'validation_error',
        field: 'presenter',
        message: `${prefix}Presenter name cannot exceed 60 characters.`,
      },
    };
  }

  const seconds = parseRawWholeNumber(obj.seconds);
  if (seconds === null || seconds < 5 || seconds > 86400) {
    return {
      ok: false,
      failure: {
        error: 'validation_error',
        field: 'seconds',
        message: `${prefix}Slide duration must be a whole number of at least 5 seconds.`,
      },
    };
  }

  const id =
    typeof obj.id === 'number' && Number.isInteger(obj.id) && obj.id > 0 ? obj.id : undefined;

  return {
    ok: true,
    data: { id, title, bullets, notes, seconds, presenter },
  };
}

export function validateSlidesBulk(
  rawSlides: unknown,
  durationMinutes: number
): ValidationResult<Slide[]> {
  if (!Array.isArray(rawSlides)) {
    return {
      ok: false,
      failure: {
        error: 'validation_error',
        field: 'slides',
        message: 'Slides must be an array.',
      },
    };
  }

  const maxSlides = getMaxSlides(durationMinutes);
  if (rawSlides.length > maxSlides) {
    return {
      ok: false,
      failure: {
        error: 'validation_error',
        field: 'slides',
        message: `A ${durationMinutes}-minute presentation allows at most ${maxSlides} slides (minimum 5s each, max 60).`,
      },
    };
  }

  const result: Slide[] = [];
  for (let i = 0; i < rawSlides.length; i++) {
    const res = validateSlideInput(rawSlides[i], i);
    if (!res.ok) return res;
    result.push({
      id: res.data.id,
      sequence: i + 1,
      title: res.data.title,
      bullets: res.data.bullets,
      notes: res.data.notes,
      seconds: res.data.seconds,
      presenter: res.data.presenter,
    });
  }

  return { ok: true, data: result };
}

import type { Slide, TimeSummary, TimelineSlide } from './types.ts';
import { cleanText, getMaxSlides } from './validation.ts';

export function formatMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatSignedMmSs(diffSeconds: number): string {
  const sign = diffSeconds > 0 ? '+' : diffSeconds < 0 ? '-' : '';
  return `${sign}${formatMmSs(Math.abs(diffSeconds))}`;
}

export function computeTimeSummary(
  slides: Array<{ seconds: number }>,
  durationMinutes: number
): TimeSummary {
  const totalSeconds = slides.reduce((sum, s) => sum + (Number.isFinite(s.seconds) ? s.seconds : 0), 0);
  const budgetSeconds = durationMinutes * 60;
  const diffSeconds = totalSeconds - budgetSeconds;
  const status = diffSeconds > 0 ? 'over' : diffSeconds < 0 ? 'under' : 'exact';
  return { totalSeconds, budgetSeconds, diffSeconds, status };
}

/**
 * Scales slide seconds proportionally so the total equals durationMinutes * 60 exactly,
 * keeping every slide >= 5 seconds.
 * If slides.length * 5 > target, reduces slide count to floor(target / 5) first.
 */
export function scaleSeconds<T extends { seconds: number }>(
  slides: T[],
  durationMinutes: number
): T[] {
  if (slides.length === 0) return [];
  const target = durationMinutes * 60;
  const maxFit = Math.floor(target / 5);
  if (maxFit <= 0) return [];

  const working = slides.length > maxFit ? slides.slice(0, maxFit) : slides;
  const currentSum = working.reduce((acc, s) => acc + Math.max(5, Math.round(s.seconds || 5)), 0);

  if (currentSum <= 0) {
    const base = Math.max(5, Math.floor(target / working.length));
    let rem = target - base * working.length;
    return working.map((s) => {
      const extra = rem > 0 ? 1 : 0;
      if (rem > 0) rem--;
      return { ...s, seconds: base + extra };
    });
  }

  const exacts = working.map((s) => (Math.max(5, Math.round(s.seconds || 5)) * target) / currentSum);
  const adjusted = working.map((s, idx) => {
    const floored = Math.max(5, Math.floor(exacts[idx]));
    return {
      slide: { ...s, seconds: floored },
      exact: exacts[idx],
      frac: exacts[idx] - Math.floor(exacts[idx]),
      idx,
    };
  });

  let sum = adjusted.reduce((acc, item) => acc + item.slide.seconds, 0);
  let diff = target - sum;

  if (diff > 0) {
    // Add 1s at a time to largest fractional parts first
    const byLargestFrac = [...adjusted].sort((a, b) => b.frac - a.frac || a.idx - b.idx);
    let cursor = 0;
    while (diff > 0) {
      byLargestFrac[cursor % byLargestFrac.length].slide.seconds += 1;
      diff--;
      cursor++;
    }
  } else if (diff < 0) {
    // Remove 1s at a time from slides above 5s, prioritizing smallest fractional parts / largest overshoot
    while (diff < 0) {
      const candidates = adjusted
        .filter((item) => item.slide.seconds > 5)
        .sort((a, b) => a.frac - b.frac || b.slide.seconds - a.slide.seconds || a.idx - b.idx);
      if (candidates.length === 0) break;
      candidates[0].slide.seconds -= 1;
      diff++;
    }
  }

  return adjusted.map((item) => item.slide);
}

/**
 * Auto-distributes time:
 * - If time remains (total < budget), adds remaining time weighted by max(1, bullet count).
 * - If over budget (total > budget), trims proportionally via scaleSeconds.
 * - Guarantees sum === budget and every slide >= 5, or returns an error if impossible.
 */
export function autoDistributeTime<T extends { seconds: number; bullets: string[] }>(
  slides: T[],
  durationMinutes: number
): { ok: true; slides: T[] } | { ok: false; message: string } {
  const budget = durationMinutes * 60;
  if (slides.length === 0) {
    return { ok: true, slides: [] };
  }
  if (slides.length * 5 > budget) {
    const maxAllowed = Math.floor(budget / 5);
    return {
      ok: false,
      message: `Cannot fit ${slides.length} slides into ${durationMinutes} minute(s) (max ${maxAllowed} slides at 5s minimum each).`,
    };
  }

  const total = slides.reduce((acc, s) => acc + s.seconds, 0);
  if (total === budget) {
    return { ok: true, slides: slides.map((s) => ({ ...s })) };
  }

  if (total > budget) {
    return { ok: true, slides: scaleSeconds(slides, durationMinutes) };
  }

  // total < budget: distribute remaining weighted by max(1, bullets.length)
  const remaining = budget - total;
  const weights = slides.map((s) => Math.max(1, s.bullets.length));
  const totalWeight = weights.reduce((a, b) => a + b, 0);

  const items = slides.map((s, idx) => {
    const exactAdd = (remaining * weights[idx]) / totalWeight;
    const floorAdd = Math.floor(exactAdd);
    return {
      slide: { ...s, seconds: Math.max(5, s.seconds + floorAdd) },
      frac: exactAdd - floorAdd,
      idx,
    };
  });

  let leftover = budget - items.reduce((acc, item) => acc + item.slide.seconds, 0);
  const byFrac = [...items].sort((a, b) => b.frac - a.frac || a.idx - b.idx);
  let cursor = 0;
  while (leftover > 0) {
    byFrac[cursor % byFrac.length].slide.seconds += 1;
    leftover--;
    cursor++;
  }

  return { ok: true, slides: items.map((i) => i.slide) };
}

export function computeSpeakingEstimate(notes: string): {
  words: number;
  estimatedSeconds: number;
} {
  const trimmed = notes.trim();
  if (!trimmed) return { words: 0, estimatedSeconds: 0 };
  const words = trimmed.split(/\s+/).filter(Boolean).length;
  const estimatedSeconds = Math.round((words / 130) * 60);
  return { words, estimatedSeconds };
}

export function computeTimeline<T extends Slide>(slides: T[]): Array<T & TimelineSlide> {
  let cursor = 0;
  return slides.map((slide) => {
    const startSeconds = cursor;
    const endSeconds = cursor + slide.seconds;
    cursor = endSeconds;
    return {
      ...slide,
      start: formatMmSs(startSeconds),
      end: formatMmSs(endSeconds),
      startSeconds,
      endSeconds,
    };
  });
}

export interface ParsedPasteResult {
  slides: Array<{
    title: string;
    bullets: string[];
    notes: string;
    seconds: number;
    presenter: string;
  }>;
  truncatedNotice: string | null;
}

/**
 * Paste & split grammar:
 * - Markdown heading (# ...), numbered line ("1. ..." or "1) ..."), or ALL-CAPS line ending with ":" starts a new slide.
 * - Lines starting with "-", "*", or "•", and indented lines, become bullets of the current slide.
 * - Blank-line-separated plain paragraphs: first line = title, remaining lines = bullets.
 * - Default seconds = max(5, floor(budget / number_of_slides)).
 */
export function parsePastedOutline(rawText: string, durationMinutes: number): ParsedPasteResult {
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  const rawSlides: Array<{ title: string; bullets: string[] }> = [];
  let current: { title: string; bullets: string[] } | null = null;
  let sawBlankSinceLast = true;

  const isHeading = (line: string): string | null => {
    const trimmed = line.trim();
    if (!trimmed) return null;
    // Markdown heading
    const mdMatch = trimmed.match(/^#{1,6}\s+(.+)$/);
    if (mdMatch) return mdMatch[1].trim();
    // Numbered line ("1. Title" or "1) Title")
    const numMatch = trimmed.match(/^\d+[.)]\s+(.+)$/);
    if (numMatch) return numMatch[1].trim();
    // ALL-CAPS line ending with ":" (at least 2 uppercase letters, no lowercase)
    if (/^[A-Z0-9\s,&/\-()'"]{2,}:$/.test(trimmed) && /[A-Z]{2,}/.test(trimmed)) {
      return trimmed.slice(0, -1).trim();
    }
    return null;
  };

  const isBullet = (rawLine: string): string | null => {
    const trimmed = rawLine.trim();
    if (!trimmed) return null;
    const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) return bulletMatch[1].trim();
    if (/^(\s{2,}|\t)/.test(rawLine)) {
      return trimmed.replace(/^[-*•]\s+/, '').trim();
    }
    return null;
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      sawBlankSinceLast = true;
      continue;
    }

    const headingTitle = isHeading(rawLine);
    if (headingTitle !== null) {
      current = { title: headingTitle, bullets: [] };
      rawSlides.push(current);
      sawBlankSinceLast = false;
      continue;
    }

    const bulletText = isBullet(rawLine);
    if (bulletText !== null) {
      if (!current) {
        current = { title: 'Slide 1', bullets: [] };
        rawSlides.push(current);
      }
      current.bullets.push(bulletText);
      sawBlankSinceLast = false;
      continue;
    }

    // Plain line: starts a new slide if no current slide OR after a blank line
    if (!current || sawBlankSinceLast) {
      current = { title: trimmed, bullets: [] };
      rawSlides.push(current);
      sawBlankSinceLast = false;
    } else {
      // Subsequent line in the same plain paragraph becomes a bullet
      current.bullets.push(trimmed);
      sawBlankSinceLast = false;
    }
  }

  const maxSlides = getMaxSlides(durationMinutes);
  const notices: string[] = [];
  let limitedSlides = rawSlides;
  if (limitedSlides.length > maxSlides) {
    notices.push(`Truncated from ${limitedSlides.length} to ${maxSlides} slides to fit the ${durationMinutes}-minute limit.`);
    limitedSlides = limitedSlides.slice(0, maxSlides);
  }

  let bulletsTruncated = false;
  let textTruncated = false;

  const budget = durationMinutes * 60;
  const defaultSeconds = Math.max(5, Math.floor(budget / Math.max(1, limitedSlides.length)));

  const sanitized = limitedSlides.map((s, idx) => {
    let title = cleanText(s.title) || `Slide ${idx + 1}`;
    if (title.length > 120) {
      title = title.slice(0, 120).trim();
      textTruncated = true;
    }
    let bullets = s.bullets
      .map((b) => cleanText(b))
      .filter((b) => b.length > 0);
    if (bullets.length > 12) {
      bullets = bullets.slice(0, 12);
      bulletsTruncated = true;
    }
    bullets = bullets.map((b) => {
      if (b.length > 200) {
        textTruncated = true;
        return b.slice(0, 200).trim();
      }
      return b;
    });
    return {
      title,
      bullets,
      notes: '',
      seconds: defaultSeconds,
      presenter: '',
    };
  });

  if (bulletsTruncated) {
    notices.push('Some slides had more than 12 bullets and were trimmed to 12.');
  }
  if (textTruncated) {
    notices.push('Some long titles or bullets were trimmed to fit character limits.');
  }

  return {
    slides: sanitized,
    truncatedNotice: notices.length > 0 ? notices.join(' ') : null,
  };
}

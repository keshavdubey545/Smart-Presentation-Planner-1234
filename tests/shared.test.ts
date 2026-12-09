import { describe, expect, it } from 'vitest';
import {
  autoDistributeTime,
  computeSpeakingEstimate,
  computeTimeSummary,
  parsePastedOutline,
  scaleSeconds,
} from '../shared/timeUtils.ts';
import { validatePresentation } from '../shared/validation.ts';

describe('Shared validation & time calculations', () => {
  it('rejects invalid duration_minutes raw values strictly', () => {
    for (const bad of [0, -5, 2.5, '', 'abc', '1e2', ' 10 ', null, undefined, true]) {
      const res = validatePresentation({
        topic: 'Product Launch Plan',
        audience: 'Leadership & Team',
        duration_minutes: bad,
      });
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.failure.field).toBe('duration_minutes');
      }
    }

    const okNum = validatePresentation({
      topic: 'Product Launch Plan',
      audience: 'Leadership & Team',
      duration_minutes: 15,
    });
    expect(okNum.ok).toBe(true);

    const okStr = validatePresentation({
      topic: 'Product Launch Plan',
      audience: 'Leadership & Team',
      duration_minutes: '45',
    });
    expect(okStr.ok).toBe(true);
  });

  it('scaleSeconds hits exact budget and keeps all slides >= 5s', () => {
    const slides = [{ seconds: 100 }, { seconds: 140 }, { seconds: 120 }];
    const scaled = scaleSeconds(slides, 5); // 300s
    const sum = scaled.reduce((a, s) => a + s.seconds, 0);
    expect(sum).toBe(300);
    expect(scaled.every((s) => s.seconds >= 5)).toBe(true);
  });

  it('autoDistributeTime weights remaining time by bullet count and trims if over', () => {
    const under = autoDistributeTime(
      [
        { seconds: 60, bullets: ['a'] },
        { seconds: 60, bullets: ['a', 'b', 'c'] },
      ],
      5
    );
    expect(under.ok).toBe(true);
    if (under.ok) {
      expect(under.slides[0].seconds + under.slides[1].seconds).toBe(300);
      expect(under.slides[1].seconds).toBeGreaterThan(under.slides[0].seconds);
    }

    const impossible = autoDistributeTime(
      Array.from({ length: 13 }, () => ({ seconds: 5, bullets: ['x'] })),
      1
    );
    expect(impossible.ok).toBe(false);
  });

  it('computes overrun status and 130 WPM speaking estimates', () => {
    expect(computeTimeSummary([{ seconds: 180 }, { seconds: 180 }], 5).status).toBe('over');
    expect(computeTimeSummary([{ seconds: 120 }, { seconds: 120 }], 5).status).toBe('under');
    expect(computeTimeSummary([{ seconds: 150 }, { seconds: 150 }], 5).status).toBe('exact');

    const est = computeSpeakingEstimate(Array(130).fill('word').join(' '));
    expect(est.words).toBe(130);
    expect(est.estimatedSeconds).toBe(60);
  });

  it('parsePastedOutline handles headings, numbered lines, ALL-CAPS:, and blank-line paragraphs', () => {
    const raw = `# Hook\n- Surprising fact\n\n2. Problem Statement\n* Detail A\n  Indented detail B\n\nOUR SOLUTION:\n- Step one`;
    const parsed = parsePastedOutline(raw, 6);
    expect(parsed.slides).toHaveLength(3);
    expect(parsed.slides[0].title).toBe('Hook');
    expect(parsed.slides[0].bullets).toEqual(['Surprising fact']);
    expect(parsed.slides[1].title).toBe('Problem Statement');
    expect(parsed.slides[1].bullets).toEqual(['Detail A', 'Indented detail B']);
    expect(parsed.slides[2].title).toBe('OUR SOLUTION');
    expect(parsed.slides[2].seconds).toBe(120);
  });
});

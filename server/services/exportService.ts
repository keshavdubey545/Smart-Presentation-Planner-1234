import type { ExportJsonPayload, Presentation, Slide } from '../../shared/types.ts';
import { computeTimeline, formatMmSs } from '../../shared/timeUtils.ts';

export function buildExportJson(
  presentation: Presentation,
  slides: Slide[]
): ExportJsonPayload {
  const timeline = computeTimeline(slides);
  const totalSeconds = timeline.reduce((acc, s) => acc + s.seconds, 0);
  return {
    topic: presentation.topic,
    audience: presentation.audience,
    duration_minutes: presentation.duration_minutes,
    total_seconds: totalSeconds,
    slides: timeline.map((s) => ({
      sequence: s.sequence,
      title: s.title,
      bullets: s.bullets,
      notes: s.notes,
      seconds: s.seconds,
      presenter: s.presenter || '',
      start: s.start,
      end: s.end,
    })),
  };
}

export function buildExportMarkdown(presentation: Presentation, slides: Slide[]): string {
  const timeline = computeTimeline(slides);
  const totalSeconds = timeline.reduce((acc, s) => acc + s.seconds, 0);
  const lines: string[] = [
    `# ${presentation.topic}`,
    '',
    `Audience: ${presentation.audience}`,
    `Target Duration: ${presentation.duration_minutes} min (${formatMmSs(presentation.duration_minutes * 60)})`,
    `Planned Total: ${formatMmSs(totalSeconds)} (${timeline.length} slides)`,
    '',
  ];

  for (const slide of timeline) {
    const presenterTag = slide.presenter ? ` — Presenter: ${slide.presenter}` : '';
    lines.push(`## ${slide.sequence}. ${slide.title} (${formatMmSs(slide.seconds)}) [${slide.start}–${slide.end}]${presenterTag}`);
    lines.push('');
    if (slide.bullets.length > 0) {
      for (const bullet of slide.bullets) {
        lines.push(`- ${bullet}`);
      }
      lines.push('');
    }
    lines.push(`Notes: ${slide.notes ? slide.notes : '(None)'}`);
    lines.push('');
  }

  return lines.join('\n').trimEnd() + '\n';
}

export function buildExportText(presentation: Presentation, slides: Slide[]): string {
  const timeline = computeTimeline(slides);
  const totalSeconds = timeline.reduce((acc, s) => acc + s.seconds, 0);
  const lines: string[] = [
    presentation.topic,
    '='.repeat(Math.min(60, Math.max(12, presentation.topic.length))),
    `Audience: ${presentation.audience}`,
    `Target Duration: ${presentation.duration_minutes} min (${formatMmSs(presentation.duration_minutes * 60)})`,
    `Planned Total: ${formatMmSs(totalSeconds)} (${timeline.length} slides)`,
    '',
  ];

  for (const slide of timeline) {
    const presenterTag = slide.presenter ? ` | Presenter: ${slide.presenter}` : '';
    lines.push(
      `${slide.sequence}. ${slide.title} (${formatMmSs(slide.seconds)}, ${slide.start}-${slide.end}${presenterTag})`
    );
    for (const bullet of slide.bullets) {
      lines.push(`  * ${bullet}`);
    }
    lines.push(`  Notes: ${slide.notes ? slide.notes : '(None)'}`);
    lines.push('');
  }

  return lines.join('\n').trimEnd() + '\n';
}

import { THEME_PALETTES, type PageAccentKey } from '../shared/themeTokens.ts';

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [r, g, b];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function isNearBlack(hex: string): boolean {
  const [r, g, b] = parseHex(hex);
  return r < 28 && g < 28 && b < 28;
}

interface CheckPair {
  mode: 'light' | 'dark';
  label: string;
  fg: string;
  bg: string;
  minRatio: number;
}

const checks: CheckPair[] = [];

for (const mode of ['light', 'dark'] as const) {
  const p = THEME_PALETTES[mode];
  checks.push(
    { mode, label: 'Primary text on canvas', fg: p.textPrimary, bg: p.bgCanvas, minRatio: 4.5 },
    { mode, label: 'Primary text on surface card', fg: p.textPrimary, bg: p.bgSurface, minRatio: 4.5 },
    { mode, label: 'Primary text on subtle input', fg: p.textPrimary, bg: p.bgSubtle, minRatio: 4.5 },
    { mode, label: 'Secondary text on canvas', fg: p.textSecondary, bg: p.bgCanvas, minRatio: 4.5 },
    { mode, label: 'Secondary text on surface card', fg: p.textSecondary, bg: p.bgSurface, minRatio: 4.5 },
    { mode, label: 'Secondary text on subtle input', fg: p.textSecondary, bg: p.bgSubtle, minRatio: 4.5 },
    { mode, label: 'Success text on success bg', fg: p.semantic.successText, bg: p.semantic.successBg, minRatio: 4.5 },
    { mode, label: 'Warning text on warning bg', fg: p.semantic.warningText, bg: p.semantic.warningBg, minRatio: 4.5 },
    { mode, label: 'Error text on error bg', fg: p.semantic.errorText, bg: p.semantic.errorBg, minRatio: 4.5 }
  );

  for (const key of ['setup', 'outline', 'notes', 'export'] as PageAccentKey[]) {
    checks.push(
      {
        mode,
        label: `Accent text (${key}) on surface card`,
        fg: p.accentTexts[key],
        bg: p.bgSurface,
        minRatio: 4.5,
      },
      {
        mode,
        label: `Accent text (${key}) on soft bg`,
        fg: p.accentTexts[key],
        bg: p.accentsSoft[key],
        minRatio: 4.5,
      },
      {
        mode,
        label: `Button text on pastel (${key}) button`,
        fg: p.accentTextOnButton,
        bg: p.accents[key],
        minRatio: 4.5,
      }
    );
  }
}

let failed = 0;

console.log('WCAG AA Contrast & No-Near-Black Verification');
console.log('==============================================');

for (const mode of ['light', 'dark'] as const) {
  const p = THEME_PALETTES[mode];
  const allColors = [
    p.bgCanvas,
    p.bgSurface,
    p.bgSubtle,
    p.textPrimary,
    p.textSecondary,
    p.borderSubtle,
    p.accentTextOnButton,
    ...Object.values(p.accents),
    ...Object.values(p.accentsBorder),
    ...Object.values(p.accentTexts),
    ...Object.values(p.accentsSoft),
    ...Object.values(p.semantic),
  ];
  for (const hex of allColors) {
    if (isNearBlack(hex)) {
      console.error(`FAIL [${mode}] Near-black color detected: ${hex}`);
      failed++;
    }
  }
}

for (const c of checks) {
  const ratio = contrastRatio(c.fg, c.bg);
  const ok = ratio >= c.minRatio;
  if (!ok) failed++;
  const status = ok ? 'PASS' : 'FAIL';
  console.log(
    `${status} [${c.mode.padEnd(5)}] ${c.label.padEnd(38)} ${c.fg} on ${c.bg} => ${ratio.toFixed(2)}:1 (min ${c.minRatio}:1)`
  );
}

console.log('==============================================');
if (failed > 0) {
  console.error(`Contrast check failed with ${failed} violation(s).`);
  process.exit(1);
} else {
  console.log(`All ${checks.length} token pairs passed WCAG AA (>= 4.5:1) with zero near-black colors.`);
}

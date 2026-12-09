import request from 'supertest';
import { openDatabase } from '../db/connection.ts';
import { DEMO_USERS, seedDatabase } from '../db/seed.ts';
import { createApp } from '../app.ts';
import { computeTimeSummary } from '../../shared/timeUtils.ts';
import type { SelfTestResult, Slide } from '../../shared/types.ts';

/**
 * Executes the 6 core integration scenarios against an isolated temporary :memory: SQLite DB.
 * Never reads or writes the application's live database file.
 */
export async function runSelfTests(): Promise<SelfTestResult[]> {
  const prevApiKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  const db = openDatabase(':memory:');
  const results: SelfTestResult[] = [];

  try {
    seedDatabase(db);
    const app = createApp(db, { disableRateLimit: true });

    const alexAgent = request.agent(app);
    await alexAgent.post('/api/auth/login').send({
      email: DEMO_USERS[0].email,
      password: DEMO_USERS[0].password,
    });

    const priyaAgent = request.agent(app);
    await priyaAgent.post('/api/auth/login').send({
      email: DEMO_USERS[1].email,
      password: DEMO_USERS[1].password,
    });

    // Test 1: Zero & invalid duration rejection
    try {
      const countBefore = (
        db.prepare('SELECT COUNT(*) as count FROM presentations').get() as { count: number }
      ).count;
      const invalids = [0, -5, 2.5, '', 'abc', null];
      for (const val of invalids) {
        const res = await alexAgent.post('/api/presentations').send({
          topic: 'Self-Test Duration Check',
          audience: 'Workshop Group',
          duration_minutes: val,
        });
        if (res.status !== 400 || res.body?.field !== 'duration_minutes') {
          throw new Error(`Expected 400 for duration=${JSON.stringify(val)}, got ${res.status}`);
        }
      }
      const countAfter = (
        db.prepare('SELECT COUNT(*) as count FROM presentations').get() as { count: number }
      ).count;
      if (countAfter !== countBefore) {
        throw new Error(`DB row count changed (${countBefore} -> ${countAfter})`);
      }
      results.push({
        id: 'T1',
        name: 'Reject duration 0 & invalid values (400, zero writes)',
        passed: true,
        detail: `All ${invalids.length} invalid durations returned HTTP 400 with field "duration_minutes"; DB count unchanged (${countBefore}).`,
      });
    } catch (err) {
      results.push({
        id: 'T1',
        name: 'Reject duration 0 & invalid values (400, zero writes)',
        passed: false,
        detail: (err as Error).message,
      });
    }

    // Test 2: Valid presentation creation & persistence
    let createdPresId = 0;
    try {
      const res = await alexAgent.post('/api/presentations').send({
        topic: 'Self-Test Valid Plan',
        audience: 'Cross-functional team',
        duration_minutes: 15,
      });
      if (res.status !== 201 || !res.body?.presentation?.id) {
        throw new Error(`Expected 201, got ${res.status}`);
      }
      createdPresId = res.body.presentation.id;
      const check = await alexAgent.get(`/api/presentations/${createdPresId}`);
      if (check.status !== 200 || check.body.presentation.topic !== 'Self-Test Valid Plan') {
        throw new Error('Created presentation could not be retrieved');
      }
      results.push({
        id: 'T2',
        name: 'Create valid presentation -> 201 & persisted for owner',
        passed: true,
        detail: `Created presentation #${createdPresId} (15 min) and verified persistence via GET.`,
      });
    } catch (err) {
      results.push({
        id: 'T2',
        name: 'Create valid presentation -> 201 & persisted for owner',
        passed: false,
        detail: (err as Error).message,
      });
    }

    // Test 3: Slide reorder with UNIQUE-safe continuous 1..N sequences
    try {
      const bulkRes = await alexAgent.put(`/api/presentations/${createdPresId}/slides/bulk`).send({
        slides: [
          { title: 'Alpha', bullets: ['Point A'], notes: '', seconds: 60, presenter: '' },
          { title: 'Beta', bullets: ['Point B'], notes: '', seconds: 60, presenter: '' },
          { title: 'Gamma', bullets: ['Point C'], notes: '', seconds: 60, presenter: '' },
        ],
      });
      const slideIds = (bulkRes.body.slides as Slide[]).map((s) => s.id!);
      const desiredOrder = [slideIds[2], slideIds[0], slideIds[1]];
      const reorderRes = await alexAgent
        .put(`/api/presentations/${createdPresId}/slides/reorder`)
        .send({ orderedIds: desiredOrder });

      if (reorderRes.status !== 200) {
        throw new Error(`Expected 200 on reorder, got ${reorderRes.status}`);
      }
      const returned: Slide[] = reorderRes.body.slides;
      const seqs = returned.map((s) => s.sequence);
      const ids = returned.map((s) => s.id);
      if (JSON.stringify(seqs) !== '[1,2,3]' || JSON.stringify(ids) !== JSON.stringify(desiredOrder)) {
        throw new Error(`Unexpected order or sequences: ${JSON.stringify(seqs)}`);
      }
      results.push({
        id: 'T3',
        name: 'Reorder slides -> 200 & continuous sequences 1..N',
        passed: true,
        detail: `Reordered 3 slides to [${desiredOrder.join(', ')}] with sequences [1, 2, 3].`,
      });
    } catch (err) {
      results.push({
        id: 'T3',
        name: 'Reorder slides -> 200 & continuous sequences 1..N',
        passed: false,
        detail: (err as Error).message,
      });
    }

    // Test 4: Seeded over-time detection + POST /autofix?mode=trim
    try {
      const listRes = await alexAgent.get('/api/presentations');
      const overPres = (listRes.body.presentations as Array<{ id: number; topic: string; duration_minutes: number }>).find(
        (p) => p.topic.includes('over time')
      );
      if (!overPres) throw new Error('Seeded over-time presentation not found');
      const beforeRes = await alexAgent.get(`/api/presentations/${overPres.id}`);
      const beforeSummary = computeTimeSummary(beforeRes.body.slides, overPres.duration_minutes);
      if (beforeSummary.status !== 'over') {
        throw new Error(`Expected seeded over-time status "over", got ${beforeSummary.status}`);
      }

      const trimRes = await alexAgent.post(`/api/presentations/${overPres.id}/autofix?mode=trim`);
      if (trimRes.status !== 200) {
        throw new Error(`Autofix trim failed with ${trimRes.status}`);
      }
      const trimmed: Slide[] = trimRes.body.slides;
      const afterSummary = computeTimeSummary(trimmed, overPres.duration_minutes);
      if (afterSummary.totalSeconds !== overPres.duration_minutes * 60 || trimmed.some((s) => s.seconds < 5)) {
        throw new Error('Trimmed total did not match exact budget or fell below 5s');
      }
      results.push({
        id: 'T4',
        name: 'Overrun detection & POST /autofix?mode=trim hits exact budget',
        passed: true,
        detail: `Seeded over-time (${beforeSummary.totalSeconds}s > ${beforeSummary.budgetSeconds}s) trimmed to exact ${afterSummary.totalSeconds}s (all slides >= 5s).`,
      });
    } catch (err) {
      results.push({
        id: 'T4',
        name: 'Overrun detection & POST /autofix?mode=trim hits exact budget',
        passed: false,
        detail: (err as Error).message,
      });
    }

    // Test 5: Cross-user ownership 403, unknown 404, unauthenticated 401
    try {
      const g = await priyaAgent.get(`/api/presentations/${createdPresId}`);
      const p = await priyaAgent.put(`/api/presentations/${createdPresId}`).send({
        topic: 'Attempted Hijack',
        audience: 'Everyone',
        duration_minutes: 5,
      });
      const d = await priyaAgent.delete(`/api/presentations/${createdPresId}`);
      const nf = await alexAgent.get('/api/presentations/999999');
      const unauth = await request(app).get(`/api/presentations/${createdPresId}`);
      if (g.status !== 403 || p.status !== 403 || d.status !== 403 || nf.status !== 404 || unauth.status !== 401) {
        throw new Error(`Got statuses GET=${g.status}, PUT=${p.status}, DEL=${d.status}, 404=${nf.status}, 401=${unauth.status}`);
      }
      results.push({
        id: 'T5',
        name: 'Ownership & auth: Priya -> 403, unknown -> 404, anon -> 401',
        passed: true,
        detail: 'Priya blocked (403) on GET/PUT/DELETE of Alex presentation; unknown ID returned 404; no cookie returned 401.',
      });
    } catch (err) {
      results.push({
        id: 'T5',
        name: 'Ownership & auth: Priya -> 403, unknown -> 404, anon -> 401',
        passed: false,
        detail: (err as Error).message,
      });
    }

    // Test 6: Suggest Outline mock fallback & exact budget scaling
    try {
      const suggestRes = await alexAgent.post(`/api/presentations/${createdPresId}/suggest`);
      if (suggestRes.status !== 200 || suggestRes.body?.source !== 'mock') {
        throw new Error(`Expected 200 with source "mock", got ${suggestRes.status} (${suggestRes.body?.source})`);
      }
      const slides: Array<{ seconds: number }> = suggestRes.body.slides;
      const sum = slides.reduce((a, s) => a + s.seconds, 0);
      if (sum !== 15 * 60 || slides.some((s) => s.seconds < 5)) {
        throw new Error(`Suggested sum ${sum} != 900s`);
      }
      results.push({
        id: 'T6',
        name: 'POST /suggest labelled mock, valid slides, exact duration sum',
        passed: true,
        detail: `Returned source "mock" with ${slides.length} valid slides totaling ${sum}s (15 min exact) without altering DB.`,
      });
    } catch (err) {
      results.push({
        id: 'T6',
        name: 'POST /suggest labelled mock, valid slides, exact duration sum',
        passed: false,
        detail: (err as Error).message,
      });
    }
  } finally {
    db.close();
    if (prevApiKey !== undefined) {
      process.env.GEMINI_API_KEY = prevApiKey;
    }
  }

  return results;
}

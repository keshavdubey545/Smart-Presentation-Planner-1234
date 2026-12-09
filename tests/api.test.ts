import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import type Database from 'better-sqlite3';
import { openDatabase } from '../server/db/connection.ts';
import { DEMO_USERS, seedDatabase } from '../server/db/seed.ts';
import { createApp } from '../server/app.ts';
import { computeTimeSummary } from '../shared/timeUtils.ts';
import type { Presentation, Slide } from '../shared/types.ts';

describe('Smart Presentation Planner API integration suite', () => {
  let db: Database.Database;
  let app: ReturnType<typeof createApp>;
  let prevApiKey: string | undefined;
  let prevDemoMode: string | undefined;

  beforeEach(() => {
    prevApiKey = process.env.GEMINI_API_KEY;
    prevDemoMode = process.env.DEMO_MODE;
    delete process.env.GEMINI_API_KEY;
    process.env.DEMO_MODE = 'true';
    process.env.NODE_ENV = 'test';
    db = openDatabase(':memory:');
    seedDatabase(db);
    app = createApp(db, { disableRateLimit: true });
  });

  afterEach(() => {
    db.close();
    if (prevApiKey !== undefined) {
      process.env.GEMINI_API_KEY = prevApiKey;
    }
    if (prevDemoMode !== undefined) {
      process.env.DEMO_MODE = prevDemoMode;
    } else {
      delete process.env.DEMO_MODE;
    }
  });

  async function loginAs(email: string, password: string) {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/login').send({ email, password });
    expect(res.status).toBe(200);
    return agent;
  }

  it('0) seeds Alex (4 plans) and Priya (1 plan) idempotently, and respects DEMO_MODE gating', async () => {
    // Re-running seed must never duplicate rows
    seedDatabase(db);
    const userCount = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
    const presCount = (db.prepare('SELECT COUNT(*) as c FROM presentations').get() as { c: number }).c;
    expect(userCount).toBe(2);
    expect(presCount).toBe(5);

    const alexAgent = await loginAs(DEMO_USERS[0].email, DEMO_USERS[0].password);
    const alexList = await alexAgent.get('/api/presentations');
    expect(alexList.status).toBe(200);
    expect(alexList.body.presentations).toHaveLength(4);

    // DEMO_MODE=false disables /api/auth/demo-login and hides flag on /api/health
    process.env.DEMO_MODE = 'false';
    const healthOff = await request(app).get('/api/health');
    expect(healthOff.body.demoMode).toBe(false);
    const demoDisabled = await request(app)
      .post('/api/auth/demo-login')
      .send({ email: DEMO_USERS[0].email });
    expect(demoDisabled.status).toBe(403);
  });

  it('1) POST /api/presentations with duration 0 and invalid values (-5, 2.5, "", "abc", null) -> 400 and writes nothing', async () => {
    const alexAgent = await loginAs(DEMO_USERS[0].email, DEMO_USERS[0].password);
    const beforeCount = (
      db.prepare('SELECT COUNT(*) as count FROM presentations').get() as { count: number }
    ).count;

    for (const invalidDuration of [0, -5, 2.5, '', 'abc', null]) {
      const res = await alexAgent.post('/api/presentations').send({
        topic: 'Invalid Duration Check',
        audience: 'Project Team',
        duration_minutes: invalidDuration,
      });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('validation_error');
      expect(res.body.field).toBe('duration_minutes');
    }

    const afterCount = (
      db.prepare('SELECT COUNT(*) as count FROM presentations').get() as { count: number }
    ).count;
    expect(afterCount).toBe(beforeCount);
  });

  it('2) creates a valid presentation -> 201 and persisted for the owner', async () => {
    const alexAgent = await loginAs(DEMO_USERS[0].email, DEMO_USERS[0].password);

    const createRes = await alexAgent.post('/api/presentations').send({
      topic: 'Q3 Product Roadmap & Launch Plan',
      audience: 'Executive Leadership',
      duration_minutes: 12,
    });
    expect(createRes.status).toBe(201);
    expect(createRes.body.presentation.topic).toBe('Q3 Product Roadmap & Launch Plan');
    expect(createRes.body.presentation.duration_minutes).toBe(12);

    const getRes = await alexAgent.get(`/api/presentations/${createRes.body.presentation.id}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.presentation.id).toBe(createRes.body.presentation.id);
  });

  it('3) reorders slides -> 200 and sequence is continuous 1..N in requested order', async () => {
    const alexAgent = await loginAs(DEMO_USERS[0].email, DEMO_USERS[0].password);
    const createRes = await alexAgent.post('/api/presentations').send({
      topic: 'Reorder Test Deck',
      audience: 'Cross-functional Team',
      duration_minutes: 10,
    });
    const presId = createRes.body.presentation.id;

    const bulkRes = await alexAgent.put(`/api/presentations/${presId}/slides/bulk`).send({
      slides: [
        { title: 'First', bullets: ['1'], notes: '', seconds: 60, presenter: '' },
        { title: 'Second', bullets: ['2'], notes: '', seconds: 90, presenter: '' },
        { title: 'Third', bullets: ['3'], notes: '', seconds: 120, presenter: '' },
        { title: 'Fourth', bullets: ['4'], notes: '', seconds: 60, presenter: '' },
      ],
    });
    expect(bulkRes.status).toBe(200);
    const createdSlides: Slide[] = bulkRes.body.slides;
    const desiredIds = [
      createdSlides[3].id!,
      createdSlides[0].id!,
      createdSlides[2].id!,
      createdSlides[1].id!,
    ];

    const reorderRes = await alexAgent
      .put(`/api/presentations/${presId}/slides/reorder`)
      .send({ orderedIds: desiredIds });

    expect(reorderRes.status).toBe(200);
    const reordered: Slide[] = reorderRes.body.slides;
    expect(reordered.map((s) => s.id)).toEqual(desiredIds);
    expect(reordered.map((s) => s.sequence)).toEqual([1, 2, 3, 4]);
    expect(reordered.map((s) => s.title)).toEqual(['Fourth', 'First', 'Third', 'Second']);
  });

  it('4) detects overrun on seeded over-time plan and POST /autofix?mode=trim makes sum === duration*60 with all slides >= 5s', async () => {
    const alexAgent = await loginAs(DEMO_USERS[0].email, DEMO_USERS[0].password);
    const listRes = await alexAgent.get('/api/presentations');
    const overPres = (listRes.body.presentations as Presentation[]).find((p) =>
      p.topic.includes('over time')
    );
    expect(overPres).toBeDefined();

    const beforeGet = await alexAgent.get(`/api/presentations/${overPres!.id}`);
    const beforeSummary = computeTimeSummary(beforeGet.body.slides, overPres!.duration_minutes);
    expect(beforeSummary.status).toBe('over');
    expect(beforeSummary.totalSeconds).toBeGreaterThan(overPres!.duration_minutes * 60);

    const trimRes = await alexAgent.post(`/api/presentations/${overPres!.id}/autofix?mode=trim`);
    expect(trimRes.status).toBe(200);
    const trimmedSlides: Slide[] = trimRes.body.slides;
    const afterSummary = computeTimeSummary(trimmedSlides, overPres!.duration_minutes);
    expect(afterSummary.totalSeconds).toBe(overPres!.duration_minutes * 60);
    expect(afterSummary.status).toBe('exact');
    expect(trimmedSlides.every((s) => s.seconds >= 5)).toBe(true);
  });

  it('5) blocks Priya GET/PUT/DELETE on Alex presentation (403), unknown id -> 404, unauthenticated -> 401', async () => {
    const alexAgent = await loginAs(DEMO_USERS[0].email, DEMO_USERS[0].password);
    const priyaAgent = await loginAs(DEMO_USERS[1].email, DEMO_USERS[1].password);

    const alexList = await alexAgent.get('/api/presentations');
    const alexPresId = alexList.body.presentations[0].id;

    const priyaGet = await priyaAgent.get(`/api/presentations/${alexPresId}`);
    expect(priyaGet.status).toBe(403);

    const priyaPut = await priyaAgent.put(`/api/presentations/${alexPresId}`).send({
      topic: 'Attempted Edit',
      audience: 'Leadership',
      duration_minutes: 10,
    });
    expect(priyaPut.status).toBe(403);

    const priyaDelete = await priyaAgent.delete(`/api/presentations/${alexPresId}`);
    expect(priyaDelete.status).toBe(403);

    const unknownRes = await alexAgent.get('/api/presentations/999999');
    expect(unknownRes.status).toBe(404);

    const unauthRes = await request(app).get(`/api/presentations/${alexPresId}`);
    expect(unauthRes.status).toBe(401);
  });

  it('6) POST /suggest uses labelled mock when GEMINI_API_KEY unset, passes validation, and sums to exact budget', async () => {
    const alexAgent = await loginAs(DEMO_USERS[0].email, DEMO_USERS[0].password);
    const createRes = await alexAgent.post('/api/presentations').send({
      topic: 'Clean Energy Microgrid Rollout',
      audience: 'Operations & Partners',
      duration_minutes: 7, // 420s
    });
    const presId = createRes.body.presentation.id;

    const suggestRes = await alexAgent.post(`/api/presentations/${presId}/suggest`);
    expect(suggestRes.status).toBe(200);
    expect(suggestRes.body.source).toBe('mock');
    expect(Array.isArray(suggestRes.body.slides)).toBe(true);
    expect(suggestRes.body.slides.length).toBeGreaterThan(0);

    const sum = suggestRes.body.slides.reduce(
      (acc: number, s: { seconds: number }) => acc + s.seconds,
      0
    );
    expect(sum).toBe(420);
    expect(suggestRes.body.slides.every((s: { seconds: number }) => s.seconds >= 5)).toBe(true);

    // Ensure suggest did NOT write to DB
    const checkGet = await alexAgent.get(`/api/presentations/${presId}`);
    expect(checkGet.body.slides).toHaveLength(0);
  });

  it('7) supports register, sample-data copy for current user, and POST /api/selftest', async () => {
    const newAgent = request.agent(app);
    const reg = await newAgent.post('/api/auth/register').send({
      name: 'Taylor Brooks',
      email: 'taylor@example.com',
      password: 'Password123!',
    });
    expect(reg.status).toBe(201);
    expect(reg.body.user.email).toBe('taylor@example.com');

    const sampleRes = await newAgent.post('/api/sample-data');
    expect(sampleRes.status).toBe(201);
    expect(sampleRes.body.createdIds).toHaveLength(4);

    const selftestRes = await newAgent.post('/api/selftest');
    expect(selftestRes.status).toBe(200);
    expect(selftestRes.body.results).toHaveLength(6);
    expect(selftestRes.body.results.every((r: { passed: boolean }) => r.passed)).toBe(true);
  });
});

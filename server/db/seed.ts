import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import type Database from 'better-sqlite3';
import { openDatabase } from './connection.ts';

export interface SeedSlide {
  title: string;
  bullets: string[];
  notes: string;
  seconds: number;
  presenter: string;
}

export interface SeedPresentationTemplate {
  topic: string;
  audience: string;
  duration_minutes: number;
  slides: SeedSlide[];
}

export const DEMO_USERS = [
  {
    name: 'Alex Morgan',
    email: 'alex@example.com',
    password: 'Demo@12345',
  },
  {
    name: 'Priya Shah',
    email: 'priya@example.com',
    password: 'Demo@12345',
  },
] as const;

export const ALEX_SAMPLE_TEMPLATES: SeedPresentationTemplate[] = [
  {
    topic: 'Introduction to Time Management',
    audience: 'Workshop participants',
    duration_minutes: 20, // 1200s exact
    slides: [
      {
        title: 'Why Time Feels Scarcer Than Ever',
        bullets: [
          'Modern calendars fragment focus across small interruptions',
          'Goal for today: leave with one repeatable weekly rhythm',
        ],
        notes: 'Open with a quick show of hands on who checks messages before breakfast.',
        seconds: 180,
        presenter: '',
      },
      {
        title: 'Prioritizing With Impact vs. Urgency',
        bullets: [
          'Separate noisy urgent requests from high-leverage work',
          'Identify your top two daily outcomes before noon',
          'Say no or defer low-value commitments clearly',
        ],
        notes: 'Walk through one real example of turning a cluttered to-do list into two priorities.',
        seconds: 300,
        presenter: '',
      },
      {
        title: 'Time-Blocking & Energy Alignment',
        bullets: [
          'Protect 90-minute deep focus blocks on your calendar',
          'Batch email, chat replies, and routine admin into set windows',
        ],
        notes: 'Remind participants that calendar blocks work best when treated like real appointments.',
        seconds: 300,
        presenter: '',
      },
      {
        title: 'Building Sustainable Recovery Breaks',
        bullets: [
          'Schedule short 5-minute resets between back-to-back sessions',
          'Plan buffer time for unexpected delays',
        ],
        notes: 'Share how a 10% weekly buffer keeps schedules realistic instead of brittle.',
        seconds: 240,
        presenter: '',
      },
      {
        title: 'Next Steps & Open Q&A',
        bullets: [
          'Pick one technique to test for the next seven days',
          'Share questions or favorite productivity habits',
        ],
        notes: 'Invite questions and wrap up on time.',
        seconds: 180,
        presenter: '',
      },
    ],
  },
  {
    topic: 'Product Launch Plan',
    audience: 'Executive leadership & cross-functional team',
    duration_minutes: 30, // 1800s exact, multi-presenter
    slides: [
      {
        title: 'Launch Vision & Success Metrics',
        bullets: [
          'Positioning statement and target customer segment',
          '90-day adoption and retention goals',
        ],
        notes: 'Set the strategic context clearly so every team sees how the metrics align.',
        seconds: 240,
        presenter: 'Alex Morgan',
      },
      {
        title: 'Customer Pain Points & Validation',
        bullets: [
          'Top three findings from 24 user interviews',
          'Beta cohort feedback and usability improvements',
        ],
        notes: 'Highlight the specific workflow bottleneck uncovered in beta testing.',
        seconds: 300,
        presenter: 'Jordan Lee',
      },
      {
        title: 'Product Readiness & Release Scope',
        bullets: [
          'Core capabilities shipping in v1.0',
          'Reliability checklist and rollback plan',
        ],
        notes: 'Keep technical status crisp and emphasize launch stability.',
        seconds: 360,
        presenter: 'Maya Chen',
      },
      {
        title: 'Go-To-Market & Channel Rollout',
        bullets: [
          'Launch day communications and partner enablement',
          'Onboarding emails, documentation, and webinar schedule',
        ],
        notes: 'Walk through the rollout calendar from Day 1 to Week 4.',
        seconds: 360,
        presenter: 'Alex Morgan',
      },
      {
        title: 'Support & Feedback Loop',
        bullets: [
          'Support triage rotation for launch week',
          'Weekly triage dashboard for post-launch polish',
        ],
        notes: 'Reassure leadership that customer feedback goes straight into rapid iterations.',
        seconds: 240,
        presenter: 'Jordan Lee',
      },
      {
        title: 'Budget, Risks & Leadership Decisions',
        bullets: [
          'Final spend vs. approved campaign budget',
          'Sign-off needed on regional rollout date',
        ],
        notes: 'Close with explicit decision owners and Q&A.',
        seconds: 300,
        presenter: 'Alex Morgan',
      },
    ],
  },
  {
    topic: 'Community Garden Proposal',
    audience: 'Neighborhood committee',
    duration_minutes: 5, // 300s exact
    slides: [
      {
        title: 'Turning an Empty Lot Into a Shared Space',
        bullets: [
          'Proposal to transform the Oak Street corner parcel',
          'Accessible raised beds for neighbors of all ages',
        ],
        notes: 'Show how little upkeep the parcel currently gets and paint the shared vision.',
        seconds: 60,
        presenter: '',
      },
      {
        title: 'Site Layout & Water Plan',
        bullets: [
          '16 modular cedar beds plus a shaded seating bench',
          'Rainwater barrel collection and drip irrigation',
        ],
        notes: 'Point out the clear walkways that meet accessibility guidelines.',
        seconds: 90,
        presenter: '',
      },
      {
        title: 'Volunteer Stewardship & Budget',
        bullets: [
          '28 neighbors already signed up for rotating weekend care',
          'Local hardware store sponsoring soil and lumber',
        ],
        notes: 'Emphasize zero ongoing cost burden to the committee.',
        seconds: 90,
        presenter: '',
      },
      {
        title: 'Approval Request & Spring Timeline',
        bullets: [
          'Requesting 12-month pilot permit starting next month',
          'Open floor for committee questions',
        ],
        notes: 'Thank the committee and ask for questions.',
        seconds: 60,
        presenter: '',
      },
    ],
  },
  {
    topic: 'Quarterly Update - over time',
    audience: 'All-hands team',
    duration_minutes: 10, // 600s budget, deliberately 750s total to show over-time warnings & fixes
    slides: [
      {
        title: 'Quarter Highlights & Wins',
        bullets: [
          'Key customer milestones delivered ahead of schedule',
          'Cross-team collaboration wins',
        ],
        notes: 'Celebrate wins briefly without lingering too long on every bullet.',
        seconds: 150,
        presenter: '',
      },
      {
        title: 'Revenue, Growth & Key Metrics',
        bullets: [
          'Quarter-over-quarter retention and pipeline growth',
          'Regional breakdown and enterprise momentum',
        ],
        notes: 'Focus on the two headline numbers rather than reading every table row.',
        seconds: 180,
        presenter: '',
      },
      {
        title: 'Operational Lessons Learned',
        bullets: [
          'Where handoffs slowed down sprint delivery',
          'Concrete process tweaks for next quarter',
        ],
        notes: 'Keep this constructive and action-oriented.',
        seconds: 180,
        presenter: '',
      },
      {
        title: 'Next Quarter Priorities',
        bullets: [
          'Top three initiatives and team owners',
          'Open Q&A with leadership',
        ],
        notes: 'Use Trim proportionally or Auto-distribute time to bring this 12:30 plan down to 10:00!',
        seconds: 240,
        presenter: '',
      },
    ],
  },
];

export const PRIYA_SAMPLE_PRESENTATION: SeedPresentationTemplate = {
  topic: 'Weekly Team Sync',
  audience: 'Engineering & design team',
  duration_minutes: 10, // 600s exact
  slides: [
    {
      title: 'Sprint Progress & Shipped Work',
      bullets: [
        'Completed items from last week',
        'Live staging links ready for review',
      ],
      notes: 'Keep updates crisp and highlight demos.',
      seconds: 150,
      presenter: 'Priya Shah',
    },
    {
      title: 'Blockers & Cross-Team Dependencies',
      bullets: [
        'Design sign-off needed on mobile navigation',
        'API contract alignment with data team',
      ],
      notes: 'Assign an owner and follow-up time for each blocker.',
      seconds: 150,
      presenter: 'Priya Shah',
    },
    {
      title: 'Upcoming Priorities This Week',
      bullets: [
        'Core deliverables and testing milestones',
        'Scheduled customer feedback sessions',
      ],
      notes: 'Confirm realistic capacity before committing.',
      seconds: 150,
      presenter: 'Priya Shah',
    },
    {
      title: 'Open Questions & Wrap-Up',
      bullets: [
        'Schedule adjustments or PTO notes',
        'Quick shoutouts and announcements',
      ],
      notes: 'Finish a minute early if no questions remain.',
      seconds: 150,
      presenter: 'Priya Shah',
    },
  ],
};

function insertTemplateForUser(
  db: Database.Database,
  ownerId: number,
  tpl: SeedPresentationTemplate
): number {
  const presInfo = db
    .prepare(
      'INSERT INTO presentations (owner_id, topic, audience, duration_minutes) VALUES (?, ?, ?, ?)'
    )
    .run(ownerId, tpl.topic, tpl.audience, tpl.duration_minutes);
  const presId = Number(presInfo.lastInsertRowid);

  const insertSlide = db.prepare(
    'INSERT INTO slides (presentation_id, sequence, title, bullets, notes, seconds, presenter) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  tpl.slides.forEach((s, idx) => {
    insertSlide.run(
      presId,
      idx + 1,
      s.title,
      JSON.stringify(s.bullets),
      s.notes,
      s.seconds,
      s.presenter
    );
  });

  return presId;
}

/**
 * Idempotent database seed:
 * Ensures demo users Alex Morgan and Priya Shah exist with their starter presentations,
 * without ever duplicating rows if run repeatedly.
 */
export function seedDatabase(db: Database.Database): void {
  const tx = db.transaction(() => {
    const findUser = db.prepare('SELECT id FROM users WHERE email = ?');
    const insertUser = db.prepare(
      'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)'
    );
    const countPres = db.prepare(
      'SELECT COUNT(*) as count FROM presentations WHERE owner_id = ?'
    );

    // 1. Alex Morgan + 4 sample presentations
    const alexMeta = DEMO_USERS[0];
    let alexRow = findUser.get(alexMeta.email) as { id: number } | undefined;
    if (!alexRow) {
      const hash = bcrypt.hashSync(alexMeta.password, 10);
      const info = insertUser.run(alexMeta.name, alexMeta.email, hash);
      alexRow = { id: Number(info.lastInsertRowid) };
    }
    const alexCount = (countPres.get(alexRow.id) as { count: number }).count;
    if (alexCount === 0) {
      for (const tpl of ALEX_SAMPLE_TEMPLATES) {
        insertTemplateForUser(db, alexRow.id, tpl);
      }
    }

    // 2. Priya Shah + 1 sample presentation
    const priyaMeta = DEMO_USERS[1];
    let priyaRow = findUser.get(priyaMeta.email) as { id: number } | undefined;
    if (!priyaRow) {
      const hash = bcrypt.hashSync(priyaMeta.password, 10);
      const info = insertUser.run(priyaMeta.name, priyaMeta.email, hash);
      priyaRow = { id: Number(info.lastInsertRowid) };
    }
    const priyaCount = (countPres.get(priyaRow.id) as { count: number }).count;
    if (priyaCount === 0) {
      insertTemplateForUser(db, priyaRow.id, PRIYA_SAMPLE_PRESENTATION);
    }
  });

  tx();
}

/**
 * Creates a fresh copy of the 4 general-audience sample presentations for the current user,
 * respecting the 100-presentation-per-user limit and never touching other users' data.
 */
export function createSampleCopyForUser(
  db: Database.Database,
  userId: number
): { ok: true; createdIds: number[] } | { ok: false; message: string } {
  const countRow = db
    .prepare('SELECT COUNT(*) as count FROM presentations WHERE owner_id = ?')
    .get(userId) as { count: number };

  if (countRow.count + ALEX_SAMPLE_TEMPLATES.length > 100) {
    return {
      ok: false,
      message: `Cannot load ${ALEX_SAMPLE_TEMPLATES.length} sample presentations: maximum limit of 100 presentations per user reached.`,
    };
  }

  const tx = db.transaction(() => {
    const ids: number[] = [];
    for (const tpl of ALEX_SAMPLE_TEMPLATES) {
      ids.push(insertTemplateForUser(db, userId, tpl));
    }
    return ids;
  });

  return { ok: true, createdIds: tx() };
}

// Allow direct execution via `npm run seed`
const currentFile = fileURLToPath(import.meta.url);
const executedFile = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (executedFile === currentFile) {
  const db = openDatabase();
  seedDatabase(db);
  db.close();
  console.log('Database seeded idempotently with Alex Morgan (4 plans) and Priya Shah (1 plan).');
}

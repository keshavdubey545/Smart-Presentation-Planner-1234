import type Database from 'better-sqlite3';
import type { Slide } from '../../shared/types.ts';

interface SlideRow {
  id: number;
  presentation_id: number;
  sequence: number;
  title: string;
  bullets: string;
  notes: string;
  seconds: number;
  presenter: string;
}

function mapSlideRow(row: SlideRow): Slide {
  let parsedBullets: string[] = [];
  try {
    const raw = JSON.parse(row.bullets);
    if (Array.isArray(raw)) {
      parsedBullets = raw.map((item) => String(item));
    }
  } catch {
    parsedBullets = [];
  }
  return {
    id: row.id,
    presentation_id: row.presentation_id,
    sequence: row.sequence,
    title: row.title,
    bullets: parsedBullets,
    notes: row.notes,
    seconds: row.seconds,
    presenter: row.presenter,
  };
}

/**
 * UNIQUE-safe renumbering inside an active transaction:
 * Step 1: shift all sequences for the presentation by +100000 to avoid UNIQUE collisions.
 * Step 2: assign 1..N sequentially.
 */
function renumberInTransaction(
  db: Database.Database,
  presentationId: number,
  orderedSlideIds: number[]
): void {
  db.prepare('UPDATE slides SET sequence = sequence + 100000 WHERE presentation_id = ?').run(
    presentationId
  );
  const updateSeq = db.prepare(
    'UPDATE slides SET sequence = ? WHERE id = ? AND presentation_id = ?'
  );
  orderedSlideIds.forEach((slideId, idx) => {
    updateSeq.run(idx + 1, slideId, presentationId);
  });
}

export function createSlideRepository(db: Database.Database) {
  return {
    listByPresentation(presentationId: number): Slide[] {
      const rows = db
        .prepare(
          'SELECT id, presentation_id, sequence, title, bullets, notes, seconds, presenter FROM slides WHERE presentation_id = ? ORDER BY sequence ASC'
        )
        .all(presentationId) as SlideRow[];
      return rows.map(mapSlideRow);
    },

    findById(slideId: number): Slide | undefined {
      const row = db
        .prepare(
          'SELECT id, presentation_id, sequence, title, bullets, notes, seconds, presenter FROM slides WHERE id = ?'
        )
        .get(slideId) as SlideRow | undefined;
      return row ? mapSlideRow(row) : undefined;
    },

    countByPresentation(presentationId: number): number {
      const row = db
        .prepare('SELECT COUNT(*) as count FROM slides WHERE presentation_id = ?')
        .get(presentationId) as { count: number };
      return row.count;
    },

    create(
      presentationId: number,
      data: {
        title: string;
        bullets: string[];
        notes: string;
        seconds: number;
        presenter: string;
      }
    ): Slide {
      const tx = db.transaction(() => {
        const existing = db
          .prepare('SELECT id FROM slides WHERE presentation_id = ? ORDER BY sequence ASC')
          .all(presentationId) as Array<{ id: number }>;

        const tempSeq = existing.length + 100001;
        const info = db
          .prepare(
            'INSERT INTO slides (presentation_id, sequence, title, bullets, notes, seconds, presenter) VALUES (?, ?, ?, ?, ?, ?, ?)'
          )
          .run(
            presentationId,
            tempSeq,
            data.title,
            JSON.stringify(data.bullets),
            data.notes,
            data.seconds,
            data.presenter
          );
        const newId = Number(info.lastInsertRowid);
        const allIds = [...existing.map((r) => r.id), newId];
        renumberInTransaction(db, presentationId, allIds);
        return newId;
      });

      const createdId = tx();
      return this.findById(createdId)!;
    },

    update(
      slideId: number,
      data: {
        title: string;
        bullets: string[];
        notes: string;
        seconds: number;
        presenter: string;
      }
    ): Slide | undefined {
      db.prepare(
        'UPDATE slides SET title = ?, bullets = ?, notes = ?, seconds = ?, presenter = ? WHERE id = ?'
      ).run(
        data.title,
        JSON.stringify(data.bullets),
        data.notes,
        data.seconds,
        data.presenter,
        slideId
      );
      return this.findById(slideId);
    },

    remove(slideId: number): { deleted: boolean; slides: Slide[] } {
      const existing = this.findById(slideId);
      if (!existing || !existing.presentation_id) {
        return { deleted: false, slides: [] };
      }
      const presentationId = existing.presentation_id;

      const tx = db.transaction(() => {
        db.prepare('DELETE FROM slides WHERE id = ?').run(slideId);
        const remaining = db
          .prepare('SELECT id FROM slides WHERE presentation_id = ? ORDER BY sequence ASC')
          .all(presentationId) as Array<{ id: number }>;
        renumberInTransaction(
          db,
          presentationId,
          remaining.map((r) => r.id)
        );
      });

      tx();
      return { deleted: true, slides: this.listByPresentation(presentationId) };
    },

    duplicate(slideId: number): Slide | undefined {
      const source = this.findById(slideId);
      if (!source || !source.presentation_id) return undefined;
      const presentationId = source.presentation_id;

      const tx = db.transaction(() => {
        const existing = db
          .prepare('SELECT id FROM slides WHERE presentation_id = ? ORDER BY sequence ASC')
          .all(presentationId) as Array<{ id: number }>;

        const tempSeq = existing.length + 100001;
        const copyTitle = `${source.title} (Copy)`.slice(0, 120);
        const info = db
          .prepare(
            'INSERT INTO slides (presentation_id, sequence, title, bullets, notes, seconds, presenter) VALUES (?, ?, ?, ?, ?, ?, ?)'
          )
          .run(
            presentationId,
            tempSeq,
            copyTitle,
            JSON.stringify(source.bullets),
            source.notes,
            source.seconds,
            source.presenter
          );
        const newId = Number(info.lastInsertRowid);

        const newOrder: number[] = [];
        for (const item of existing) {
          newOrder.push(item.id);
          if (item.id === slideId) {
            newOrder.push(newId);
          }
        }
        renumberInTransaction(db, presentationId, newOrder);
        return newId;
      });

      const createdId = tx();
      return this.findById(createdId);
    },

    reorder(presentationId: number, orderedSlideIds: number[]): Slide[] {
      const tx = db.transaction(() => {
        renumberInTransaction(db, presentationId, orderedSlideIds);
      });
      tx();
      return this.listByPresentation(presentationId);
    },

    replaceAllBulk(
      presentationId: number,
      slides: Array<{
        title: string;
        bullets: string[];
        notes: string;
        seconds: number;
        presenter: string;
      }>
    ): Slide[] {
      const tx = db.transaction(() => {
        db.prepare('DELETE FROM slides WHERE presentation_id = ?').run(presentationId);
        const insertStmt = db.prepare(
          'INSERT INTO slides (presentation_id, sequence, title, bullets, notes, seconds, presenter) VALUES (?, ?, ?, ?, ?, ?, ?)'
        );
        slides.forEach((s, idx) => {
          insertStmt.run(
            presentationId,
            idx + 1,
            s.title,
            JSON.stringify(s.bullets),
            s.notes,
            s.seconds,
            s.presenter
          );
        });
      });

      tx();
      return this.listByPresentation(presentationId);
    },
  };
}

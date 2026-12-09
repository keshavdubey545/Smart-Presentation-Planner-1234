import type Database from 'better-sqlite3';
import type { Presentation } from '../../shared/types.ts';

export function createPresentationRepository(db: Database.Database) {
  return {
    listByOwner(
      ownerId: number,
      limit = 50,
      offset = 0
    ): { presentations: Presentation[]; total: number } {
      const totalRow = db
        .prepare('SELECT COUNT(*) as count FROM presentations WHERE owner_id = ?')
        .get(ownerId) as { count: number };

      const rows = db
        .prepare(
          `SELECT
            p.id,
            p.owner_id,
            p.topic,
            p.audience,
            p.duration_minutes,
            COUNT(s.id) AS slide_count,
            COALESCE(SUM(s.seconds), 0) AS total_seconds
          FROM presentations p
          LEFT JOIN slides s ON s.presentation_id = p.id
          WHERE p.owner_id = ?
          GROUP BY p.id
          ORDER BY p.id DESC
          LIMIT ? OFFSET ?`
        )
        .all(ownerId, limit, offset) as Presentation[];

      return { presentations: rows, total: totalRow.count };
    },

    countByOwner(ownerId: number): number {
      const row = db
        .prepare('SELECT COUNT(*) as count FROM presentations WHERE owner_id = ?')
        .get(ownerId) as { count: number };
      return row.count;
    },

    countAll(): number {
      const row = db.prepare('SELECT COUNT(*) as count FROM presentations').get() as { count: number };
      return row.count;
    },

    findById(id: number): Presentation | undefined {
      return db
        .prepare(
          `SELECT
            p.id,
            p.owner_id,
            p.topic,
            p.audience,
            p.duration_minutes,
            COUNT(s.id) AS slide_count,
            COALESCE(SUM(s.seconds), 0) AS total_seconds
          FROM presentations p
          LEFT JOIN slides s ON s.presentation_id = p.id
          WHERE p.id = ?
          GROUP BY p.id`
        )
        .get(id) as Presentation | undefined;
    },

    create(
      ownerId: number,
      data: { topic: string; audience: string; duration_minutes: number }
    ): Presentation {
      const info = db
        .prepare(
          'INSERT INTO presentations (owner_id, topic, audience, duration_minutes) VALUES (?, ?, ?, ?)'
        )
        .run(ownerId, data.topic, data.audience, data.duration_minutes);
      const id = Number(info.lastInsertRowid);
      return {
        id,
        owner_id: ownerId,
        topic: data.topic,
        audience: data.audience,
        duration_minutes: data.duration_minutes,
        slide_count: 0,
        total_seconds: 0,
      };
    },

    update(
      id: number,
      data: { topic: string; audience: string; duration_minutes: number }
    ): Presentation | undefined {
      db.prepare(
        'UPDATE presentations SET topic = ?, audience = ?, duration_minutes = ? WHERE id = ?'
      ).run(data.topic, data.audience, data.duration_minutes, id);
      return this.findById(id);
    },

    remove(id: number): boolean {
      const res = db.prepare('DELETE FROM presentations WHERE id = ?').run(id);
      return res.changes > 0;
    },

    duplicate(sourceId: number, ownerId: number): Presentation | undefined {
      const source = db
        .prepare('SELECT id, owner_id, topic, audience, duration_minutes FROM presentations WHERE id = ?')
        .get(sourceId) as Presentation | undefined;
      if (!source) return undefined;

      const sourceSlides = db
        .prepare(
          'SELECT sequence, title, bullets, notes, seconds, presenter FROM slides WHERE presentation_id = ? ORDER BY sequence ASC'
        )
        .all(sourceId) as Array<{
          sequence: number;
          title: string;
          bullets: string;
          notes: string;
          seconds: number;
          presenter: string;
        }>;

      const copyTopic = `${source.topic} (Copy)`.slice(0, 120);

      const tx = db.transaction(() => {
        const info = db
          .prepare(
            'INSERT INTO presentations (owner_id, topic, audience, duration_minutes) VALUES (?, ?, ?, ?)'
          )
          .run(ownerId, copyTopic, source.audience, source.duration_minutes);
        const newId = Number(info.lastInsertRowid);

        const insertSlide = db.prepare(
          'INSERT INTO slides (presentation_id, sequence, title, bullets, notes, seconds, presenter) VALUES (?, ?, ?, ?, ?, ?, ?)'
        );
        sourceSlides.forEach((s, idx) => {
          insertSlide.run(newId, idx + 1, s.title, s.bullets, s.notes, s.seconds, s.presenter);
        });
        return newId;
      });

      const newId = tx();
      return this.findById(newId);
    },
  };
}

import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

export function openDatabase(dbPath?: string): Database.Database {
  const resolved = dbPath ?? process.env.DATABASE_PATH ?? './data/app.db';
  if (resolved !== ':memory:') {
    const dir = path.dirname(path.resolve(process.cwd(), resolved));
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new Database(resolved === ':memory:' ? ':memory:' : path.resolve(process.cwd(), resolved));
  db.pragma('foreign_keys = ON');
  if (resolved !== ':memory:') {
    db.pragma('journal_mode = WAL');
  }
  applySchema(db);
  return db;
}

export function applySchema(db: Database.Database): void {
  db.pragma('foreign_keys = ON');
  const schemaPath = path.resolve(process.cwd(), 'server/db/schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');
  db.exec(sql);
}

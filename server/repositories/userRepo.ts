import type Database from 'better-sqlite3';

export interface UserRow {
  id: number;
  name: string;
  email: string;
  password_hash: string;
}

export function createUserRepository(db: Database.Database) {
  return {
    findByEmail(email: string): UserRow | undefined {
      return db
        .prepare('SELECT id, name, email, password_hash FROM users WHERE email = ?')
        .get(email) as UserRow | undefined;
    },

    findById(id: number): { id: number; name: string; email: string } | undefined {
      return db
        .prepare('SELECT id, name, email FROM users WHERE id = ?')
        .get(id) as { id: number; name: string; email: string } | undefined;
    },

    create(name: string, email: string, passwordHash: string): { id: number; name: string; email: string } {
      const info = db
        .prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)')
        .run(name, email, passwordHash);
      return { id: Number(info.lastInsertRowid), name, email };
    },
  };
}

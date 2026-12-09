CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS presentations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER NOT NULL,
  topic TEXT NOT NULL,
  audience TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL CHECK(typeof(duration_minutes) = 'integer' AND duration_minutes BETWEEN 1 AND 240),
  FOREIGN KEY (owner_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS slides (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  presentation_id INTEGER NOT NULL,
  sequence INTEGER NOT NULL,
  title TEXT NOT NULL,
  bullets TEXT NOT NULL DEFAULT '[]',
  notes TEXT NOT NULL DEFAULT '',
  seconds INTEGER NOT NULL CHECK(typeof(seconds) = 'integer' AND seconds >= 5),
  presenter TEXT NOT NULL DEFAULT '',
  FOREIGN KEY (presentation_id) REFERENCES presentations(id) ON DELETE CASCADE,
  UNIQUE (presentation_id, sequence)
);

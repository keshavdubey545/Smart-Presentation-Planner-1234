import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { openDatabase } from './server/db/connection.ts';
import { seedDatabase } from './server/db/seed.ts';
import { isDemoMode } from './server/middleware/auth.ts';
import { createApp } from './server/app.ts';

async function startServer() {
  const port = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  const db = openDatabase();

  // Auto-seed only when DEMO_MODE=true and the database is empty
  if (isDemoMode()) {
    const usersCount = (
      db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number }
    ).count;
    if (usersCount === 0) {
      seedDatabase(db);
      console.log('Auto-seeded demo accounts and sample presentations (DEMO_MODE=true).');
    }
  }

  const app = createApp(db);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(500).send('Frontend build not found. Run npm run build first.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(
      `Smart Presentation Planner listening on http://0.0.0.0:${port} (${isProd ? 'production' : 'development'}, DEMO_MODE=${isDemoMode()})`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

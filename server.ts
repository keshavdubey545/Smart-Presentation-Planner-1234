import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { openDatabase } from './server/db/connection.ts';
import { seedDatabase } from './server/db/seed.ts';
import { isDemoMode } from './server/middleware/auth.ts';
import { createApp } from './server/app.ts';

async function startServer() {
  const port = Number(process.env.PORT || 3000);
  const distDir = path.resolve(process.cwd(), 'dist');
  const isProd =
    process.env.NODE_ENV === 'production' ||
    (process.env.npm_lifecycle_event === 'start' && fs.existsSync(distDir));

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
  const httpServer = http.createServer(app);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const enableHmr =
      process.env.ENABLE_HMR === 'true' && process.env.DISABLE_HMR !== 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: enableHmr ? true : false,
        ws: enableHmr ? { server: httpServer } : false,
        watch: enableHmr ? {} : null,
      },
      appType: 'spa',
      plugins: enableHmr
        ? []
        : [
            {
              name: 'disable-vite-ws-when-hmr-off',
              enforce: 'post',
              transform(code, id) {
                if (id.includes('vite/dist/client/client.mjs')) {
                  return code.replace(
                    'transport.connect(createHMRHandler(handleMessage));',
                    '/* HMR disabled: WebSocket connection skipped */'
                  );
                }
              },
            },
          ],
    });
    app.use(vite.middlewares);
  } else {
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

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(
      `Smart Presentation Planner listening on http://0.0.0.0:${port} (${isProd ? 'production' : 'development'}, DEMO_MODE=${isDemoMode()})`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { app, initDbIfConfigured, ROOT_DIR } from './api/_app.js';

const PORT = Number(process.env.PORT) || 3000;

app.use((req, res, next) => {
  const reqPath = req.path.toLowerCase();
  if (
    reqPath.startsWith('/.git') ||
    reqPath.startsWith('/.env') ||
    reqPath.startsWith('/api/') ||
    reqPath === '/server.ts' ||
    reqPath === '/server.local.js' ||
    reqPath === '/data/admin-credentials.json'
  ) {
    res.status(404).send('Not Found');
    return;
  }
  next();
});

app.use(express.static(ROOT_DIR, { extensions: ['html'] }));

app.get('/', (_req, res) => {
  res.sendFile(path.join(ROOT_DIR, 'index.html'));
});

if (!process.env.VERCEL) {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
    void initDbIfConfigured();
  });
}

export default app;

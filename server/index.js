/** @file Composes the HTTP app. Importing it never opens a listening socket. */
import express from 'express';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { accounts } from './routes/accounts.js';
import { characters } from './routes/characters.js';

export const app = express();
app.get('/api/health', (_request, response) => {
  response.json({ ok: true, name: 'the-slipstream-of-time' });
});
// Keep body size bounded before parsing account or character payloads.
app.use('/api', express.json({ limit: '16kb' }));
app.use('/api', accounts);
app.use('/api/characters', characters);
app.use('/api', (_request, response) => response.status(404).json({ error: 'Unknown API route' }));
app.use('/api', (error, _request, response, next) => {
  if (response.headersSent) return next(error);
  if (error.type === 'entity.parse.failed') return response.status(400).json({ error: 'Invalid JSON' });
  if (error.type === 'entity.too.large') return response.status(413).json({ error: 'Request too large' });
  return response.status(500).json({ error: 'Internal server error' });
});
app.use(express.static(fileURLToPath(new URL('../client/', import.meta.url))));

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // Local development is HTTP; deployment terminates HTTPS and manages certificates.
  app.listen(Number(process.env.PORT ?? 3000));
}

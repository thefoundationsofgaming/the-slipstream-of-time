/** @file Composes the HTTP app. Importing it never opens a listening socket. */
import express from 'express';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const app = express();
app.get('/api/health', (_request, response) => {
  response.json({ ok: true, name: 'the-slipstream-of-time' });
});
app.use(express.static(fileURLToPath(new URL('../client/', import.meta.url))));

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // Local development is HTTP; deployment terminates HTTPS and manages certificates.
  app.listen(Number(process.env.PORT ?? 3000));
}

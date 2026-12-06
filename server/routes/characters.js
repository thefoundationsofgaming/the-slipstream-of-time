/** @file Character routes use only authenticated identity for every ownership decision. */
import { Router } from 'express';
import { accountForBearer } from './accounts.js';
import { createCharacter, deleteCharacterForAccount, listCharactersForAccount } from '../storage/db.js';

export const characters = Router();
characters.use((request, response, next) => {
  const accountId = accountForBearer(request.get('Authorization'));
  if (accountId === undefined) return response.set('WWW-Authenticate', 'Bearer').status(401).json({ error: 'Authentication required' });
  response.locals.accountId = accountId;
  next();
});

characters.post('/', (request, response) => {
  const raw = request.body?.name;
  const name = typeof raw === 'string' ? raw.trim() : '';
  if (!name || name.length > 48 || /[\u0000-\u001f\u007f]/u.test(name)) {
    return response.status(400).json({ error: 'Invalid character name' });
  }
  // Ignore client-supplied owner and character data; the seam supplies defaults.
  return response.status(201).json(createCharacter(response.locals.accountId, name));
});

characters.get('/', (_request, response) => {
  response.set('Cache-Control', 'no-store').json(listCharactersForAccount(response.locals.accountId));
});

characters.delete('/:id', (request, response) => {
  const id = Number(request.params.id);
  response.set('Cache-Control', 'no-store');
  // Missing and foreign IDs intentionally share the same response.
  if (!/^[1-9]\d*$/.test(request.params.id) || !Number.isSafeInteger(id) ||
      !deleteCharacterForAccount(response.locals.accountId, id)) {
    return response.status(404).json({ error: 'Character not found' });
  }
  return response.json({ ok: true });
});

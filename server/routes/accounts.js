/** @file JSON signup and signin endpoints; session identity never comes from the client body. */
import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { createAccount, getAccountByUsername, verifyPassword } from '../storage/db.js';

export const accounts = Router();
// Sessions are in memory by design for this scaffold, as on the studio's other server.
// Restarting the process requires signing in again.
const sessions = new Map();

/** Parse the session header and resolve its server-owned identity.
 * @param {string|undefined} header Authorization header.
 * @returns {{id:number, username:string}|undefined} Authenticated identity, if any.
 */
function identityForBearer(header) {
  const match = /^Bearer ([a-f0-9]{64})$/i.exec(header ?? '');
  return match ? sessions.get(match[1]) : undefined;
}

/** Resolve a bearer token to the account ID used for character ownership.
 * @param {string|undefined} header Authorization header.
 * @returns {number|undefined} Authenticated account ID, if any.
 */
export function accountForBearer(header) {
  return identityForBearer(header)?.id;
}

accounts.get('/me', (request, response) => {
  const identity = identityForBearer(request.get('Authorization'));
  response.set('Cache-Control', 'no-store');
  if (!identity) return response.set('WWW-Authenticate', 'Bearer').status(401).json({ error: 'Authentication required' });
  return response.json({ username: identity.username });
});

/** Require simple usernames and bounded passwords before invoking scrypt. @param {object} body JSON payload. */
function valid(body) {
  return typeof body?.username === 'string' && /^[a-z0-9_]{3,32}$/i.test(body.username) &&
    typeof body.password === 'string' && body.password.length >= 8 && body.password.length <= 128;
}

accounts.post('/signup', async (request, response) => {
  if (!valid(request.body)) return response.status(400).json({ error: 'Invalid username or password format' });
  const { username, password } = request.body;
  if (!(await createAccount(username, password))) return response.status(409).json({ error: 'Username already exists' });
  return response.status(201).json({ username });
});

accounts.post('/signin', async (request, response) => {
  if (!valid(request.body)) return response.status(400).json({ error: 'Invalid username or password format' });
  const { username, password } = request.body;
  const account = getAccountByUsername(username);
  if (!(await verifyPassword(account, password))) return response.status(401).json({ error: 'Invalid credentials' });
  const token = randomBytes(32).toString('hex');
  // Keep only public identity and the internal ownership key, never verifier material.
  sessions.set(token, { id: account.id, username: account.username });
  return response.set('Cache-Control', 'no-store').json({ token });
});

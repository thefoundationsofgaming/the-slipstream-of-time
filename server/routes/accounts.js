/** @file JSON signup and signin endpoints; session identity never comes from the client body. */
import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { createAccount, createSession, getAccountByUsername, getAccountForSession, revokeSession, verifyPassword } from '../storage/db.js';

export const accounts = Router();

/** Extract the opaque token without trusting client-supplied identity. */
function tokenForBearer(header) {
  return /^Bearer ([a-f0-9]{64})$/i.exec(header ?? '')?.[1];
}

/** Parse the session header and resolve its server-owned identity.
 * @param {string|undefined} header Authorization header.
 * @returns {{id:number, username:string}|undefined} Authenticated identity, if any.
 */
function identityForBearer(header) {
  const token = tokenForBearer(header);
  return token ? getAccountForSession(token) : undefined;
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

/** Check common ASCII mailbox addresses, not the full RFC syntax. @param {unknown} email Signup input. */
function validEmail(email) {
  return typeof email === 'string' && email.length <= 254 &&
    /^[a-z0-9_+%-]+(?:\.[a-z0-9_+%-]+)*@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i.test(email) &&
    !/\s/.test(email) && email.indexOf('@') <= 64;
}

accounts.post('/signup', async (request, response) => {
  if (!valid(request.body)) return response.status(400).json({ error: 'Invalid username or password format' });
  const { username, password } = request.body;
  const { email } = request.body;
  if (!validEmail(email)) return response.status(400).json({ error: 'A valid email address is required' });
  const conflict = await createAccount(username, password, email.toLowerCase());
  if (conflict === 'username') return response.status(409).json({ error: 'Username already exists' });
  if (conflict === 'email') return response.status(409).json({ error: 'Email already exists' });
  return response.status(201).json({ username });
});

accounts.post('/signin', async (request, response) => {
  if (!valid(request.body)) return response.status(400).json({ error: 'Invalid username or password format' });
  const { username, password } = request.body;
  const account = getAccountByUsername(username);
  if (!(await verifyPassword(account, password))) return response.status(401).json({ error: 'Invalid credentials' });
  const token = randomBytes(32).toString('hex');
  createSession(token, account.id);
  return response.set('Cache-Control', 'no-store').json({ token });
});

accounts.post('/signout', (request, response) => {
  const token = tokenForBearer(request.get('Authorization'));
  response.set('Cache-Control', 'no-store');
  // Delete in one step so only an active session can be signed out.
  if (!token || !revokeSession(token)) {
    return response.set('WWW-Authenticate', 'Bearer').status(401).json({ error: 'Authentication required' });
  }
  return response.json({ ok: true });
});

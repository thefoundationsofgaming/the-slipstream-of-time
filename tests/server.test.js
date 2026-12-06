/** @file Boots the app on an ephemeral loopback port to check the public pipeline. */
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';

const oldDirectory = process.env.SLIPSTREAM_DATA_DIR;
let directory, closeDatabase;

let server, base;
before(async () => {
  // The seam opens its database at import time; point it at temp storage first.
  directory = await mkdtemp(join(tmpdir(), 'slipstream-test-'));
  process.env.SLIPSTREAM_DATA_DIR = directory;
  const { app } = await import('../server/index.js');
  ({ closeDatabase } = await import('../server/storage/db.js'));
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + server.address().port;
});
after(async () => {
  try {
    if (server?.listening) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  } finally {
    closeDatabase?.();
    if (oldDirectory === undefined) delete process.env.SLIPSTREAM_DATA_DIR;
    else process.env.SLIPSTREAM_DATA_DIR = oldDirectory;
    if (directory) await rm(directory, { recursive: true, force: true });
  }
});

test('root serves the game title', async () => {
  const response = await fetch(base + '/');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /text\/html/);
  assert.match(await response.text(), /THE SLIPSTREAM OF TIME/);
});
test('health returns the service identity', async () => {
  const response = await fetch(base + '/api/health');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, name: 'the-slipstream-of-time' });
});

/** Send JSON and optionally act as an authenticated player. */
function request(path, body, token, method = body === undefined ? 'GET' : 'POST') {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = 'Bearer ' + token;
  return fetch(base + '/api/' + path, {
    method, headers, body: JSON.stringify(body),
  });
}

const a = { username: 'PlayerA', password: 'test-password-a', email: 'A@x.com' };
const b = { username: 'PlayerB', password: 'test-password-b', email: 'b@x.com' };

/** Check successful signin and return the opaque token. */
async function signIn(credentials) {
  const response = await request('signin', credentials);
  assert.equal(response.status, 200);
  const { token } = await response.json();
  assert.match(token, /^[a-f0-9]{64}$/);
  return token;
}

test('signup validates input and rejects case-insensitive duplicate usernames', async () => {
  assert.equal((await request('signup', { ...a, password: 'short' })).status, 400);
  const response = await request('signup', a);
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { username: a.username });
  assert.equal((await request('signup', { ...a, username: a.username.toLowerCase(), email: 'other@x.com' })).status, 409);
});

test('signup rejects missing and malformed email and case-insensitive duplicate email', async () => {
  const { username, password } = b;
  assert.equal((await request('signup', { username, password })).status, 400);
  for (const email of ['not-an-email', 'a@@x.com', 'a@-x.com', 'a..b@x.com', 'a@x.com\n', 'a'.repeat(255) + '@x.com']) {
    assert.equal((await request('signup', { username, password, email })).status, 400);
  }
  const conflict = await request('signup', { username, password, email: 'a@x.com' });
  assert.equal(conflict.status, 409);
  assert.deepEqual(await conflict.json(), { error: 'Email already exists' });
});

test('signin rejects a wrong password and returns a token for a correct password', async () => {
  assert.equal((await request('signin', { ...a, password: 'test-wrong-password' })).status, 401);
  const token = await signIn({ username: a.username, password: a.password });
  const me = await request('me', undefined, token);
  assert.equal(me.status, 200);
  assert.deepEqual(await me.json(), { username: a.username });
});

test('both character endpoints reject a missing session', async () => {
  assert.equal((await request('characters')).status, 401);
  assert.equal((await request('characters', { name: 'Unauthenticated' })).status, 401);
});

test('characters round-trip and each account sees only its own records', async () => {
  assert.equal((await request('signup', b)).status, 201);
  const tokenA = await signIn(a);
  const tokenB = await signIn(b);
  const first = await request('characters', { name: 'Aster', account_id: 2, data: { level: 999 } }, tokenA);
  const second = await request('characters', { name: 'Briar' }, tokenB);
  assert.equal(first.status, 201);
  assert.equal(second.status, 201);
  const rowA = await first.json();
  const rowB = await second.json();
  assert.equal(rowA.name, 'Aster');
  assert.equal(rowB.name, 'Briar');
  assert.deepEqual(rowA.data, {});
  assert.notEqual(rowA.id, rowB.id);
  for (const [token, row] of [[tokenA, rowA], [tokenB, rowB]]) {
    const response = await request('characters', undefined, token);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), [row]);
  }
});

test('me returns the stored username for the authenticated account', async () => {
  const player = { username: 'SessionPlayer', password: 'test-session-password', email: 'session-player@example.com' };
  assert.equal((await request('signup', player)).status, 201);
  const token = await signIn({ ...player, username: player.username.toLowerCase() });
  const response = await request('me', undefined, token);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { username: player.username });
});

test('me rejects missing and unknown bearer tokens', async () => {
  assert.equal((await request('me')).status, 401);
  assert.equal((await request('me', undefined, '0'.repeat(64))).status, 401);
});

test('signout rejects missing and unknown tokens', async () => {
  assert.equal((await request('signout', {})).status, 401);
  assert.equal((await request('signout', {}, '0'.repeat(64))).status, 401);
});

test('signout revokes the bearer for identity and characters', async () => {
  const token = await signIn(a);
  assert.equal((await request('me', undefined, token)).status, 200);
  const signedOut = await request('signout', {}, token);
  assert.equal(signedOut.status, 200);
  assert.deepEqual(await signedOut.json(), { ok: true });
  assert.equal((await request('me', undefined, token)).status, 401);
  assert.equal((await request('characters', undefined, token)).status, 401);
  assert.equal((await request('signout', {}, token)).status, 401);
});

test('a bearer survives a fresh server on the same SQLite directory', async () => {
  const dataDir = join(directory, 'restart');
  const appUrl = new URL('../server/index.js', import.meta.url).href;
  const dbUrl = new URL('../server/storage/db.js', import.meta.url).href;
  // Each worker imports the app and opens SQLite independently; no module state survives.
  const source = `import { parentPort } from 'node:worker_threads';
    const { app } = await import(${JSON.stringify(appUrl)});
    const { closeDatabase } = await import(${JSON.stringify(dbUrl)});
    const listener = app.listen(0, '127.0.0.1', () => parentPort.postMessage(listener.address().port));
    listener.on('error', error => { throw error; });
    parentPort.once('message', () => listener.close(error => {
      if (error) throw error;
      closeDatabase();
      parentPort.close();
    }));`;

  async function withServer(run) {
    const worker = new Worker(new URL('data:text/javascript,' + encodeURIComponent(source)), {
      env: { ...process.env, SLIPSTREAM_DATA_DIR: dataDir },
    });
    try {
      const [port] = await once(worker, 'message');
      const result = await run('http://127.0.0.1:' + port + '/api/');
      const exited = once(worker, 'exit');
      worker.postMessage('close');
      assert.deepEqual(await exited, [0]);
      return result;
    } finally {
      await worker.terminate();
    }
  }

  const player = { username: 'RestartPlayer', password: 'test-restart-password', email: 'restart-player@example.com' };
  const token = await withServer(async url => {
    const options = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(player) };
    assert.equal((await fetch(url + 'signup', options)).status, 201);
    const signedIn = await fetch(url + 'signin', options);
    assert.equal(signedIn.status, 200);
    const { token } = await signedIn.json();
    assert.match(token, /^[a-f0-9]{64}$/);
    return token;
  });
  await withServer(async url => {
    const response = await fetch(url + 'me', { headers: { Authorization: 'Bearer ' + token } });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { username: player.username });
  });
});

async function createTestCharacter(token, name) {
  const response = await request('characters', { name }, token);
  assert.equal(response.status, 201);
  return response.json();
}

const removeCharacter = (id, token) => request('characters/' + id, undefined, token, 'DELETE');

test('an owner can delete a character and it disappears from the roster', async () => {
  const token = await signIn(a);
  const row = await createTestCharacter(token, 'Willow');
  const removed = await removeCharacter(row.id, token);
  assert.equal(removed.status, 200);
  assert.deepEqual(await removed.json(), { ok: true });
  const roster = await request('characters', undefined, token);
  assert.equal(roster.status, 200);
  assert.ok(!(await roster.json()).some(character => character.id === row.id));
  const missing = await removeCharacter(row.id, token);
  assert.equal(missing.status, 404);
  assert.deepEqual(await missing.json(), { error: 'Character not found' });
});

test('deleting a foreign character returns not found and leaves it intact', async () => {
  const other = await signIn(a);
  const owner = await signIn(b);
  const row = await createTestCharacter(owner, 'Hazel');
  const denied = await removeCharacter(row.id, other);
  assert.equal(denied.status, 404);
  assert.deepEqual(await denied.json(), { error: 'Character not found' });
  const roster = await request('characters', undefined, owner);
  assert.equal(roster.status, 200);
  assert.deepEqual((await roster.json()).find(character => character.id === row.id), row);
});

test('character deletion requires a valid bearer', async () => {
  for (const token of [undefined, '0'.repeat(64)]) {
    const denied = await removeCharacter(1, token);
    assert.equal(denied.status, 401);
    assert.equal(denied.headers.get('WWW-Authenticate'), 'Bearer');
  }
});

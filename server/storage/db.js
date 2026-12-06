/** @file SQLite persistence seam. All statements are scoped here, never in routes. */
import Database from 'better-sqlite3';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const directory = process.env.SLIPSTREAM_DATA_DIR ?? fileURLToPath(new URL('../../data/', import.meta.url));
mkdirSync(directory, { recursive: true });
const db = new Database(join(directory, 'slipstream.db'));
db.pragma('foreign_keys = ON');
db.exec(`
  CREATE TABLE IF NOT EXISTS accounts (
    id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    email TEXT NOT NULL COLLATE NOCASE,
    salt BLOB NOT NULL, hash BLOB NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY NOT NULL, account_id INTEGER NOT NULL REFERENCES accounts(id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS characters (
    id INTEGER PRIMARY KEY, account_id INTEGER NOT NULL REFERENCES accounts(id),
    name TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    data TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(data))
  );
  CREATE INDEX IF NOT EXISTS characters_owner ON characters(account_id, id);
`);
// Lightweight migration for databases created before email existed. Existing accounts
// have no email (empty string) until recreated; only real addresses must be unique.
db.transaction(() => {
  if (!db.pragma('table_info(accounts)').some(column => column.name === 'email')) {
    db.exec("ALTER TABLE accounts ADD COLUMN email TEXT NOT NULL COLLATE NOCASE DEFAULT ''");
  }
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS accounts_email ON accounts(email COLLATE NOCASE) WHERE email <> ''");
}).immediate();
const insertAccount = db.prepare('INSERT INTO accounts (username, email, salt, hash) VALUES (?, ?, ?, ?) ON CONFLICT(username) DO NOTHING');
const getAccount = db.prepare('SELECT id, username, salt, hash FROM accounts WHERE username = ?');
const insertCharacter = db.prepare('INSERT INTO characters (account_id, name) VALUES (?, ?)');
const listCharacters = db.prepare('SELECT id, name, created_at, data FROM characters WHERE account_id = ? ORDER BY id');
const deleteCharacter = db.prepare('DELETE FROM characters WHERE account_id = ? AND id = ?');
const getCharacter = db.prepare('SELECT id, name, created_at, data FROM characters WHERE account_id = ? AND id = ?');
const insertSession = db.prepare('INSERT INTO sessions (token, account_id) VALUES (?, ?)');
const getSessionAccount = db.prepare('SELECT accounts.id, accounts.username FROM sessions JOIN accounts ON accounts.id = sessions.account_id WHERE sessions.token = ?');
const deleteSession = db.prepare('DELETE FROM sessions WHERE token = ?');
const dummySalt = randomBytes(16);
const dummyHash = Buffer.alloc(64);

/** Store a salted password verifier; return the conflicting field, if any.
 * @param {string} username Validated account name.
 * @param {string} password Validated plaintext, never stored.
 * @param {string} email Validated, lowercase email address.
 * @returns {Promise<null|'username'|'email'>} The conflict, or null on success.
 */
export async function createAccount(username, password, email) {
  const salt = randomBytes(16);
  const hash = await derive(password, salt, 64);
  try {
    return insertAccount.run(username, email, salt, hash).changes === 1 ? null : 'username';
  } catch (error) {
    if (error.code === 'SQLITE_CONSTRAINT_UNIQUE' && error.message.endsWith('accounts.email')) return 'email';
    throw error;
  }
}

/** Look up private verifier material. Never serialize this record to a client.
 * @param {string} username Validated account name.
 * @returns {{id:number, username:string, salt:Buffer, hash:Buffer}|undefined} Private record.
 */
export function getAccountByUsername(username) { return getAccount.get(username); }

/** Derive and compare equal-length buffers, even for an unknown username.
 * @param {{salt:Buffer,hash:Buffer}|undefined} account Private verifier record.
 * @param {string} password Candidate password.
 * @returns {Promise<boolean>} Whether a real account matched.
 */
export async function verifyPassword(account, password) {
  const calculated = await derive(password, account?.salt ?? dummySalt, 64);
  return timingSafeEqual(calculated, account?.hash ?? dummyHash) && Boolean(account);
}

/** Decode a stored JSON text field into its API representation. @param {object} row Stored character. */
function decode(row) { return { ...row, data: JSON.parse(row.data) }; }

/** Insert a default character for the authenticated owner.
 * @param {number} accountId Server-resolved owner.
 * @param {string} name Validated character name.
 * @returns {object} Public character record.
 */
export function createCharacter(accountId, name) {
  const { lastInsertRowid } = insertCharacter.run(accountId, name);
  return decode(getCharacter.get(accountId, lastInsertRowid));
}

/** Read only an owner's own characters. @param {number} accountId Server-resolved owner.
 * @returns {object[]} Public character records.
 */
export function listCharactersForAccount(accountId) { return listCharacters.all(accountId).map(decode); }

/** Permanently delete an owned character. Revisit deletion when characters gain persistent world history.
 * @param {number} accountId Server-resolved owner.
 * @param {number} characterId Target character.
 * @returns {boolean} Whether a row was deleted.
 */
export function deleteCharacterForAccount(accountId, characterId) {
  return deleteCharacter.run(accountId, characterId).changes === 1;
}

/** Release the SQLite handle before test teardown deletes its temporary directory. */
export function closeDatabase() { db.close(); }
/** Persist a bearer token for an authenticated account. */
export function createSession(token, accountId) {
  insertSession.run(token, accountId);
}

/** Resolve a session to its current account identity, or undefined. */
export function getAccountForSession(token) {
  return getSessionAccount.get(token);
}

/** Revoke a session, reporting whether the token was active. */
export function revokeSession(token) {
  return deleteSession.run(token).changes === 1;
}

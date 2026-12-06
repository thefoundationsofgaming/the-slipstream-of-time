/** @file Same-origin account requests and the title screen's in-memory session state. */
const storageKey = 'slipstream.token';
let token = null;
export const state = { username: null, characters: [], chosenCharacterId: null };

// sessionStorage is a deliberate early-project choice: revisit it during security hardening.
// When storage is unavailable, the current page still works with the in-memory token.
function remember(next) {
  token = next;
  try {
    if (next) sessionStorage.setItem(storageKey, next);
    else sessionStorage.removeItem(storageKey);
  } catch { /* Storage can be disabled by the browser. */ }
}

async function request(path, body, bearer, method = body === undefined ? 'GET' : 'POST') {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (bearer) headers.Authorization = 'Bearer ' + bearer;
  const response = await fetch('/api/' + path, {
    method, headers, body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(data?.error || 'Request failed (' + response.status + ').');
    error.status = response.status;
    throw error;
  }
  if (data === null) throw new Error('The server did not return valid JSON.');
  return data;
}

/** Send the signup-only email without changing the title controller's sign-in path. */
export function signUp(username, password, email = document.getElementById('signup-email')?.value) {
  return request('signup', { username, password, email });
}

export async function signIn(username, password) {
  const { token: issued } = await request('signin', { username, password });
  const identity = await request('me', undefined, issued);
  remember(issued);
  state.username = identity.username;
}

export async function restoreSession() {
  let stored;
  try { stored = sessionStorage.getItem(storageKey); } catch { return; }
  if (!stored) return;
  try {
    const identity = await request('me', undefined, stored);
    token = stored;
    state.username = identity.username;
  } catch (error) {
    if (error.status !== 401) throw error;
    remember(null);
  }
}

/** Request server revocation, but clear this browser immediately even when offline. */
export function signOut() {
  if (token) {
    // Dispatch with the current bearer before clearing it; the title controller resets synchronously.
    void request('signout', {}, token).catch(() => {
      console.debug('Could not confirm server-side sign-out.');
    });
  }
  remember(null);
  Object.assign(state, { username: null, characters: [], chosenCharacterId: null });
}

export async function listCharacters() {
  state.characters = await request('characters', undefined, token);
}

export async function createCharacter(name) {
  const character = await request('characters', { name }, token);
  state.characters = [...state.characters, character];
}

export function chooseCharacter(id) {
  state.chosenCharacterId = id;
}

/** Remove a character from local state only after the server confirms deletion.
 * @param {number} id Character to remove.
 */
export async function deleteCharacter(id) {
  const { ok } = await request('characters/' + encodeURIComponent(id), undefined, token, 'DELETE');
  if (ok !== true) throw new Error('Deletion was not confirmed.');
  state.characters = state.characters.filter(character => character.id !== id);
  if (state.chosenCharacterId === id) state.chosenCharacterId = null;
}

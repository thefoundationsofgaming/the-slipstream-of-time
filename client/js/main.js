/** @file Boots the title scene and checks the same-origin server independently of WebGL. */
import { initScreens } from './screens.js';
import * as accounts from './accounts.js';
import { initBackdrop } from './backdrop.js';

initBackdrop(document.querySelector('#backdrop'));

const health = document.querySelector('#health');
fetch('/api/health').then(async response => {
  if (!response.ok || (await response.json()).ok !== true) throw new Error('Unhealthy');
  health.textContent = 'Server online';
}).catch(() => { health.textContent = 'Server unavailable'; });

// A missing CDN script or unavailable WebGL must not hide the title.
const B = window.BABYLON;
if (B?.Engine.isSupported()) {
  const canvas = document.querySelector('#world');
  const engine = new B.Engine(canvas, true, { alpha: true });
  const scene = new B.Scene(engine);
  // Clear to transparent so only the existing torus sits over the painting.
  scene.clearColor = new B.Color4(0, 0, 0, 0);
  new B.FreeCamera('title', new B.Vector3(0, 0, -9), scene).setTarget(B.Vector3.Zero());
  new B.HemisphericLight('ambient', new B.Vector3(1, 1, -1), scene).intensity = .35;
  const ring = B.MeshBuilder.CreateTorus('placeholder', { diameter: 4, thickness: .09 }, scene);
  ring.rotation.x = .8;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  engine.runRenderLoop(() => {
    if (!still.matches) ring.rotation.z += Math.min(engine.getDeltaTime(), 50) * .00015;
    scene.render();
  });
  window.addEventListener('resize', () => engine.resize());
}

/** Keep all account interactions on the title screen, independent of the scene. */
function setupAccounts() {
  const byId = id => document.getElementById(id);
  const panel = byId('accounts');
  const credentials = byId('credentials');
  const characters = byId('characters');
  const username = byId('username');
  const password = byId('password');
  const list = byId('character-list');
  const retry = byId('reload-characters');
  const errorLine = byId('account-error');
  const status = byId('account-status');
  const { state } = accounts;
  let creating = false;
  let busy = false;
  let loaded = false;

  function setMode(create) {
    creating = create;
    byId('account-mode').textContent = create ? 'Create account' : 'Sign in';
    byId('account-submit').textContent = byId('account-mode').textContent;
    byId('account-toggle').textContent = create ? 'Back to sign in' : 'Create an account instead';
    password.autocomplete = create ? 'new-password' : 'current-password';
    password.value = '';
  }

  function render() {
    const signedIn = state.username !== null;
    credentials.hidden = signedIn;
    characters.hidden = !signedIn;
    byId('signed-in').textContent = signedIn ? 'Signed in as ' + state.username : '';
    byId('empty-characters').hidden = !loaded || state.characters.length > 0;
    retry.hidden = !signedIn || loaded;
    byId('character-form').hidden = !loaded;
    list.replaceChildren();
    for (const character of state.characters) {
      const row = document.createElement('li');
      const button = document.createElement('button');
      const date = document.createElement('small');
      button.type = 'button';
      button.textContent = character.name;
      button.setAttribute('aria-pressed', String(state.chosenCharacterId === character.id));
      // SQLite's CURRENT_TIMESTAMP is UTC; display its stored calendar date.
      date.textContent = 'Created ' + character.created_at.slice(0, 10) + ' (UTC)';
      button.append(date);
      button.addEventListener('click', () => {
        accounts.chooseCharacter(character.id);
        for (const other of list.querySelectorAll('button')) {
          other.setAttribute('aria-pressed', String(other === button));
        }
        status.textContent = 'Selected ' + character.name + '.';
      });
      row.append(button);
      list.append(row);
    }
  }

  function reset() {
    accounts.signOut();
    loaded = false;
    username.value = '';
    byId('character-name').value = '';
    setMode(false);
    render();
  }

  // Serialize mutations and reads so a delayed response can't overwrite a newer session.
  async function run(action, authenticated = false) {
    if (busy) return;
    busy = true;
    errorLine.textContent = '';
    panel.setAttribute('aria-busy', 'true');
    for (const button of panel.querySelectorAll('button')) button.disabled = true;
    try {
      await action();
    } catch (error) {
      if (authenticated && error.status === 401 && state.username !== null) {
        reset();
        status.textContent = '';
        username.focus();
      }
      errorLine.textContent = error.name === 'TimeoutError' ? 'The request timed out.' : error.message;
    } finally {
      busy = false;
      for (const button of panel.querySelectorAll('button')) button.disabled = false;
      panel.removeAttribute('aria-busy');
    }
  }

  async function loadCharacters() {
    await accounts.listCharacters();
    loaded = true;
    render();
  }

  byId('account-toggle').addEventListener('click', () => {
    setMode(!creating);
    errorLine.textContent = status.textContent = '';
    username.focus();
  });
  byId('account-form').addEventListener('submit', event => {
    event.preventDefault();
    void run(async () => {
      status.textContent = '';
      if (creating) {
        await accounts.signUp(username.value, password.value);
        setMode(false);
        status.textContent = 'Account created. Sign in with your password.';
        password.focus();
      } else {
        await accounts.signIn(username.value, password.value);
        password.value = '';
        render();
        byId('signed-in').focus();
        await loadCharacters();
      }
    }, true);
  });
  retry.addEventListener('click', () => void run(loadCharacters, true));
  byId('character-form').addEventListener('submit', event => {
    event.preventDefault();
    void run(async () => {
      const name = byId('character-name');
      await accounts.createCharacter(name.value);
      name.value = '';
      render();
      status.textContent = 'Character created.';
      name.focus();
    }, true);
  });
  byId('sign-out').addEventListener('click', () => {
    reset();
    errorLine.textContent = '';
    status.textContent = 'Signed out.';
    username.focus();
  });
  void run(async () => {
    try {
      await accounts.restoreSession();
    } finally {
      render();
      panel.hidden = false;
    }
    if (state.username !== null) await loadCharacters();
  }, true);
}

const start = document.querySelector('#start-screen');
if (start) void initScreens(start);
else setupAccounts();

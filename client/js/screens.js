/** @file Owns the start screen; never starts a world scene. */
import * as api from './accounts.js';
import { initBackdrop } from './backdrop.js';

const settingsKey = 'slipstream-title-settings';

/** Bind the title views and restore an existing bearer session. */
export async function initScreens(root) {
  const $ = id => root.querySelector('#' + id);
  const views = [...root.querySelectorAll('[data-view]')];
  const backdrop = document.querySelector('#backdrop');
  const painting = $('backdrop-setting');
  const motion = $('motion-setting');
  // Keep this compatible with the title markup before Settings is added.
  if (backdrop && painting && motion) {
    let saved;
    try { saved = JSON.parse(localStorage.getItem(settingsKey)); } catch { /* Use defaults. */ }
    if ([...painting.options].some(option => option.value === saved?.backdrop)) painting.value = saved.backdrop;
    motion.value = saved?.motion === 'off' ? 'off' : 'on';
    // Bootstrap already picked Random; do not reroll it merely by opening Settings.
    let randomImage = backdrop.style.backgroundImage;
    const apply = () => {
      if (painting.value === 'random') {
        if (!randomImage) randomImage = initBackdrop(backdrop);
        backdrop.style.backgroundImage = randomImage;
      } else initBackdrop(backdrop, painting.value);
      root.dataset.motion = motion.value;
    };
    apply();
    painting.onchange = motion.onchange = () => {
      apply();
      try {
        localStorage.setItem(settingsKey, JSON.stringify({ backdrop: painting.value, motion: motion.value }));
        error('settings-note');
      } catch { error('settings-note', 'Your browser could not save these settings for another visit.'); }
    };
  }
  let view, busy = false, loaded = false;
  let closeDelete;
  const deleteTemplate = $('character-delete-template');
  const error = (id, text = '') => { $(id).textContent = text; };
  function show(name, focus) {
    view = name;
    for (const panel of views) panel.hidden = panel.dataset.view !== name;
    root.querySelector(focus || '[data-view="' + name + '"] [data-focus]')?.focus();
  }
  function closeCreate() {
    $('new-character').reset();
    $('new-character').hidden = true;
    $('open-create').setAttribute('aria-expanded', 'false');
    $('open-create').focus();
  }
  function back() {
    if (busy) return;
    if (view === 'signin' || view === 'signup') {
      $(view + '-form').reset();
      error(view + '-error');
      show('landing', '[data-open="' + view + '"]');
    } else if (view === 'settings' || view === 'exit') {
      show('landing', '[data-open="' + view + '"]');
    } else if (view === 'characters' && closeDelete) {
      closeDelete();
    } else if (view === 'characters' && !$('new-character').hidden) {
      error('character-error');
      closeCreate();
    }
  }
  for (const button of root.querySelectorAll('[data-open]')) button.onclick = () => {
    if (busy || !views.some(panel => panel.dataset.view === button.dataset.open)) return;
    if (button.dataset.open === 'exit' && $('exit-note')) error('exit-note');
    show(button.dataset.open);
  };
  const leave = $('leave-title');
  if (leave && $('exit-note')) leave.onclick = () => {
    // Closing a user-opened tab is commonly refused; do not alter the session.
    try { window.close(); } catch { /* The fallback below also covers silent refusal. */ }
    setTimeout(() => {
      if (view === 'exit' && !window.closed) error('exit-note', 'Your browser kept the tab open. You can close it whenever you like.');
    }, 150);
  };
  for (const button of root.querySelectorAll('[data-back]')) button.onclick = back;

  // Keep ordinary Tab order; arrows are a shortcut within each group.
  root.addEventListener('keydown', event => {
    if (event.key === 'Escape') { back(); return; }
    const group = event.target.closest('button')?.closest('[data-arrows]');
    const direction = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[event.key];
    if (!group || !direction) return;
    const buttons = [...group.querySelectorAll('button:not(:disabled)')].filter(button => !button.closest('[hidden]'));
    event.preventDefault();
    buttons[(buttons.indexOf(event.target) + direction + buttons.length) % buttons.length]?.focus();
  });

  async function run(button, label, errorId, action, fallback) {
    if (busy) return;
    busy = true;
    const normal = button.textContent;
    const focused = document.activeElement === button;
    button.disabled = true;
    button.textContent = label;
    error(errorId);
    try { await action(); }
    catch (failure) { error(errorId, failure.status ? failure.message : fallback); }
    finally {
      busy = false;
      button.disabled = false;
      button.textContent = normal;
      if (focused && document.activeElement === document.body && !button.closest('[hidden]')) button.focus();
    }
  }

  /** Bind the optional controls; older roster markup remains unchanged. */
  function bindDelete(row, character, index) {
    if (!deleteTemplate?.content) return;
    const controls = deleteTemplate.content.cloneNode(true);
    const trigger = controls.querySelector('[data-delete-open]');
    const panel = controls.querySelector('[data-delete-panel]');
    const prompt = controls.querySelector('[data-delete-prompt]');
    const confirm = controls.querySelector('[data-delete-confirm]');
    const cancel = controls.querySelector('[data-delete-cancel]');
    const note = controls.querySelector('[data-delete-error]');
    prompt.textContent = 'Let ' + character.name + ' go? This cannot be undone.';
    prompt.id = 'delete-prompt-' + character.id;
    panel.id = 'delete-panel-' + character.id;
    panel.setAttribute('aria-labelledby', prompt.id);
    trigger.setAttribute('aria-controls', panel.id);
    trigger.setAttribute('aria-label', 'Delete ' + character.name);
    function close(restore = true) {
      panel.hidden = true;
      trigger.setAttribute('aria-expanded', 'false');
      note.textContent = '';
      closeDelete = undefined;
      if (restore) trigger.focus();
    }
    trigger.onclick = () => {
      if (busy) return;
      if (!panel.hidden) { close(); return; }
      closeDelete?.(false);
      if (!$('new-character').hidden) closeCreate();
      closeDelete = close;
      panel.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
      cancel.focus();
    };
    cancel.onclick = () => { if (!busy) close(); };
    confirm.onclick = async () => {
      if (busy) return;
      busy = true;
      const normal = confirm.textContent;
      confirm.disabled = cancel.disabled = true;
      confirm.textContent = 'Deleting...';
      panel.setAttribute('aria-busy', 'true');
      note.textContent = '';
      try {
        await api.deleteCharacter(character.id);
        renderCards();
        error('world-note', character.name + ' was deleted.');
        // Keep selection separate from focus: next card, previous card, or Create.
        const cards = $('cards').querySelectorAll('[aria-pressed]');
        (cards[Math.min(index, cards.length - 1)] || $('open-create')).focus();
      } catch (failure) {
        note.textContent = failure.status ? failure.message : 'Could not confirm deletion. Please try again.';
      } finally {
        busy = false;
        confirm.disabled = cancel.disabled = false;
        confirm.textContent = normal;
        panel.removeAttribute('aria-busy');
        if (row.isConnected && document.activeElement === document.body) confirm.focus();
      }
    };
    row.append(controls);
  }

  function renderCards() {
    closeDelete = undefined;
    const { characters, chosenCharacterId } = api.state;
    $('cards').replaceChildren();
    for (const [index, character] of characters.entries()) {
      const row = document.createElement('li');
      const card = document.createElement('button');
      const date = document.createElement('small');
      card.type = 'button';
      card.textContent = character.name;
      card.setAttribute('aria-pressed', String(character.id === chosenCharacterId));
      date.textContent = 'Created ' + character.created_at.slice(0, 10) + ' (UTC)';
      card.append(date);
      card.onclick = () => {
        if (busy) return;
        api.chooseCharacter(character.id);
        for (const other of $('cards').querySelectorAll('[aria-pressed]')) other.setAttribute('aria-pressed', String(other === card));
        $('enter-world').disabled = false;
        error('world-note');
      };
      row.append(card);
      bindDelete(row, character, index);
      $('cards').append(row);
    }
    $('empty-roster').hidden = !loaded || characters.length > 0;
    $('enter-world').disabled = !characters.some(character => character.id === chosenCharacterId);
    $('open-create').disabled = !loaded;
  }
  async function loadCards() {
    await api.listCharacters();
    loaded = true;
    renderCards();
    if (document.activeElement === $('retry-roster')) ($('cards').querySelector('button') || $('open-create')).focus();
    $('retry-roster').hidden = true;
  }
  async function openRoster() {
    loaded = false;
    $('greeting').textContent = 'Welcome back, ' + api.state.username;
    error('world-note');
    error('character-error');
    $('new-character').hidden = true;
    $('new-character').reset();
    $('open-create').setAttribute('aria-expanded', 'false');
    $('sign-out-new').disabled = true;
    renderCards();
    $('retry-roster').hidden = true;
    show('characters');
    try { await loadCards(); }
    catch {
      error('character-error', 'Could not load characters. Please try again.');
      $('retry-roster').hidden = false;
    } finally {
      $('sign-out-new').disabled = false;
      if (document.activeElement === $('greeting')) ($('cards').querySelector('button') || (loaded ? $('open-create') : $('retry-roster'))).focus();
    }
  }

  for (const name of ['signin', 'signup']) {
    $(name + '-form').onsubmit = event => {
      event.preventDefault();
      if (busy) return;
      const fields = new FormData(event.currentTarget);
      const username = fields.get('username').trim();
      const password = fields.get('password');
      const signup = name === 'signup';
      if (signup && password !== fields.get('confirmation')) {
        error('signup-error', 'Passwords do not match. Re-enter your password in Confirm password.');
        $('confirm-password').focus();
        return;
      }
      const form = event.currentTarget;
      void run(form.querySelector('[type=submit]'), signup ? 'Creating account...' : 'Signing in...', name + '-error', async () => {
        if (signup) {
          await api.signUp(username, password, fields.get('email').trim());
          form.reset();
          $('signin-username').value = username;
          error('signin-error');
          show('signin', '#signin-password');
          error('signin-note', 'Account created. Sign in to continue.');
        } else {
          await api.signIn(username, password);
          form.reset();
          error('signin-note');
          await openRoster();
        }
      }, 'Could not reach the server. Please try again.');
    };
  }
  $('retry-roster').onclick = () => run($('retry-roster'), 'Loading...', 'character-error', loadCards, 'Could not load characters. Please try again.');
  $('open-create').onclick = () => {
    if (busy) return;
    closeDelete?.(false);
    $('new-character').hidden = false;
    $('open-create').setAttribute('aria-expanded', 'true');
    $('new-name').focus();
  };
  $('cancel-create').onclick = back;
  $('new-character').onsubmit = event => {
    event.preventDefault();
    const name = $('new-name').value.trim();
    if (!name) { error('character-error', 'Enter a character name.'); return; }
    void run($('create-character'), 'Creating...', 'character-error', async () => {
      await api.createCharacter(name);
      closeCreate();
      renderCards();
      error('world-note', 'Character created.');
    }, 'Could not create the character. Please try again.');
  };
  $('enter-world').onclick = () => error('world-note', 'The world is still waking.');
  $('sign-out-new').onclick = () => {
    if (busy) return;
    api.signOut();
    show('landing');
  };
  try { await api.restoreSession(); }
  catch { error('landing-note', 'Could not restore your session. You can sign in again.'); }
  if (api.state.username !== null) await openRoster();
  else show('landing');
}

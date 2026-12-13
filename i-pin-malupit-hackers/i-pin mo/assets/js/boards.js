/* i-Pin Boards: browser-local albums for saved photos and videos. */
(function () {
  'use strict';
  const $ = (selector, root = document) => root.querySelector(selector);
  const currentUser = (() => { try { return JSON.parse(sessionStorage.getItem('ipinCurrentUser') || 'null'); } catch (_) { return null; } })();
  const email = (currentUser && currentUser.email ? currentUser.email : 'guest').toLowerCase();
  const BOARD_KEY = 'ipinBoardsByUser';
  const root = $('#boardModalRoot');
  let activeBoardId = null;

  function readJSON(key, fallback) { try { const value = JSON.parse(localStorage.getItem(key) || 'null'); return value == null ? fallback : value; } catch (_) { return fallback; } }
  function writeJSON(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (_) { alert('Hindi na-save. Baka puno na ang browser storage.'); return false; } }
  function getBoardsMap() { const map = readJSON(BOARD_KEY, {}); return map && typeof map === 'object' ? map : {}; }
  function getBoards() { const map = getBoardsMap(); return Array.isArray(map[email]) ? map[email] : []; }
  function saveBoards(boards) { const map = getBoardsMap(); map[email] = boards; return writeJSON(BOARD_KEY, map); }

  // Accepts the common saved-pin keys used by earlier i-Pin page versions.
  function getSavedPins() {
    const found = [];
    const keys = ['ipinSavedPins', 'ipinPins', 'savedPins', 'pins', 'ipinPins_' + email];
    const accountPins = readJSON('ipinSavedPinsByUser', {});
    if (accountPins && Array.isArray(accountPins[email])) {
      accountPins[email].forEach((pin, index) => {
        if (!pin || typeof pin !== 'object') return;
        const media = pin.image || pin.imageUrl || pin.video || pin.url || pin.src || pin.mediaUrl || pin.media;
        if (!media) return;
        const id = String(pin.id ?? `account-${index}-${media}`);
        if (!found.some(item => item.id === id)) found.push({ ...pin, id, media: String(media), title: pin.title || pin.name || 'Untitled pin', type: String(pin.type || (pin.video ? 'video' : '')).toLowerCase() });
      });
    }
    keys.forEach(key => {
      const raw = readJSON(key, []);
      let list = Array.isArray(raw) ? raw : (raw && Array.isArray(raw[email]) ? raw[email] : []);
      list.forEach((pin, index) => {
        if (!pin || typeof pin !== 'object') return;
        const media = pin.image || pin.imageUrl || pin.video || pin.url || pin.src || pin.mediaUrl || pin.media;
        if (!media) return;
        const id = String(pin.id ?? pin.pinId ?? `${key}-${index}-${media}`);
        if (!found.some(item => item.id === id)) found.push({ ...pin, id, media: String(media), title: pin.title || pin.name || 'Untitled pin', type: String(pin.type || (pin.video ? 'video' : '')).toLowerCase() });
      });
    });
    return found;
  }
  function safe(value) { return String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch])); }
  function isVideo(pin) { return pin.type.includes('video') || /\.(mp4|webm|ogg)(\?|#|$)/i.test(pin.media); }
  function mediaMarkup(pin) { const url = safe(pin.media); return isVideo(pin) ? `<video src="${url}" muted playsinline preload="metadata"></video>` : `<img src="${url}" alt="${safe(pin.title)}" loading="lazy" onerror="this.style.opacity='.15'">`; }
  function openModal(html) { root.innerHTML = `<div class="board-modal-backdrop" id="boardBackdrop"><div class="board-modal" role="dialog" aria-modal="true">${html}</div></div>`; $('#boardBackdrop').addEventListener('click', e => { if (e.target.id === 'boardBackdrop') closeModal(); }); }
  function closeModal() { root.innerHTML = ''; }

  function openCreateModal() {
    const pins = getSavedPins();
    const picker = pins.length ? pins.map(pin => `<label class="pin-option"><input type="checkbox" name="boardPins" value="${safe(pin.id)}"><span>${mediaMarkup(pin)}</span><span>${safe(pin.title)}<br><small>${isVideo(pin) ? 'Video' : 'Photo'}</small></span></label>`).join('') : '<p class="modal-hint">Wala pang saved pins na mapipili. Puwede ka pa ring gumawa ng board at magdagdag ng pins kapag may na-save ka na.</p>';
    openModal(`<button class="board-close" type="button" aria-label="Close">×</button><p class="eyebrow">MAKE A COLLECTION</p><h2>Create a Board</h2><form id="createBoardForm"><label for="boardName">Board name</label><input id="boardName" maxlength="60" required placeholder="e.g. Travel Inspiration"><label for="boardDescription">Description (optional)</label><textarea id="boardDescription" maxlength="180" placeholder="What is this collection about?"></textarea><label>Add saved photos and videos</label><div class="pin-picker">${picker}</div><div class="board-modal-actions"><button class="secondary-btn" type="button" data-close>Cancel</button><button class="primary" type="submit">Create Board</button></div></form>`);
    $('.board-close', root).onclick = closeModal; $('[data-close]', root).onclick = closeModal;
    $('#createBoardForm', root).addEventListener('submit', e => {
      e.preventDefault(); const name = $('#boardName', root).value.trim(); if (!name) return;
      const selected = [...root.querySelectorAll('input[name="boardPins"]:checked')].map(input => input.value);
      const allPins = getSavedPins();
      const board = { id: `board-${Date.now()}`, name, description: $('#boardDescription', root).value.trim(), pinIds: selected, createdAt: new Date().toISOString() };
      const boards = getBoards(); boards.unshift(board);
      if (saveBoards(boards)) { closeModal(); renderBoards(); }
    });
  }

  function renderBoards() {
    activeBoardId = null; $('#boardDetail').hidden = true; $('#backToBoards').hidden = true; $('#boardsDescription').textContent = 'Collect your saved photos and videos into albums.';
    const boards = getBoards(); const empty = $('#boardsEmpty'); const grid = $('#boardsGrid');
    empty.hidden = boards.length > 0; grid.hidden = boards.length === 0; grid.innerHTML = '';
    boards.forEach(board => {
      const pins = getSavedPins().filter(pin => (board.pinIds || []).includes(pin.id));
      const cover = pins.slice(0, 4).map(mediaMarkup).join('') || '<div class="board-cover-placeholder">▤</div>';
      const card = document.createElement('article'); card.className = 'board-card'; card.tabIndex = 0; card.setAttribute('role', 'button'); card.setAttribute('aria-label', `Open ${board.name}`);
      card.innerHTML = `<div class="board-cover ${pins.length === 1 ? 'single' : ''}">${cover}</div><div class="board-info"><h3>${safe(board.name)}</h3><p>${pins.length} ${pins.length === 1 ? 'Pin' : 'Pins'}${board.description ? ` · ${safe(board.description)}` : ''}</p></div>`;
      card.addEventListener('click', () => openBoard(board.id)); card.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openBoard(board.id); } }); grid.appendChild(card);
    });
  }

  function openBoard(id) {
    const board = getBoards().find(item => item.id === id); if (!board) return;
    activeBoardId = id; $('#boardsEmpty').hidden = true; $('#boardsGrid').hidden = true; $('#boardDetail').hidden = false; $('#backToBoards').hidden = false;
    $('#boardsDescription').textContent = board.description || 'Your saved inspiration in one place.';
    const pins = getSavedPins().filter(pin => (board.pinIds || []).includes(pin.id));
    const cards = pins.map(pin => `<article class="detail-pin">${mediaMarkup(pin)}<p>${safe(pin.title)} <button class="board-action" data-remove-pin="${safe(pin.id)}" type="button">Remove</button></p></article>`).join('');
    $('#boardDetail').innerHTML = `<div class="detail-top"><div><p class="eyebrow">YOUR COLLECTION</p><h2 class="page-title">${safe(board.name)}</h2><p>${pins.length} saved ${pins.length === 1 ? 'item' : 'items'}</p></div><div><button class="board-action" id="addPinsButton" type="button">＋ Add Pins</button> <button class="board-action" id="deleteBoardButton" type="button">Delete Board</button></div></div>${pins.length ? `<div class="detail-pins">${cards}</div>` : `<div class="board-empty"><h2>This board is empty</h2><p>Add your saved photos and videos to this collection.</p><button class="primary" id="addPinsEmpty" type="button">＋ Add Pins</button></div>`}`;
    $('#addPinsButton')?.addEventListener('click', () => openAddPins(board)); $('#addPinsEmpty')?.addEventListener('click', () => openAddPins(board));
    $('#deleteBoardButton').addEventListener('click', () => { if (!confirm(`Delete the board “${board.name}”? Your original saved pins will not be deleted.`)) return; saveBoards(getBoards().filter(item => item.id !== id)); renderBoards(); });
    $('#boardDetail').querySelectorAll('[data-remove-pin]').forEach(button => button.addEventListener('click', () => { const updated = getBoards().map(item => item.id === id ? {...item, pinIds:(item.pinIds || []).filter(pinId => pinId !== button.dataset.removePin)} : item); saveBoards(updated); openBoard(id); }));
  }

  function openAddPins(board) {
    const available = getSavedPins().filter(pin => !(board.pinIds || []).includes(pin.id));
    const picker = available.length ? available.map(pin => `<label class="pin-option"><input type="checkbox" name="addBoardPins" value="${safe(pin.id)}">${mediaMarkup(pin)}<span>${safe(pin.title)}<br><small>${isVideo(pin) ? 'Video' : 'Photo'}</small></span></label>`).join('') : '<p class="modal-hint">Wala nang ibang saved pins na maidagdag. Mag-save muna ng bagong photo o video.</p>';
    openModal(`<button class="board-close" type="button" aria-label="Close">×</button><p class="eyebrow">UPDATE YOUR COLLECTION</p><h2>Add Pins to ${safe(board.name)}</h2><form id="addPinsForm"><div class="pin-picker">${picker}</div><div class="board-modal-actions"><button class="secondary-btn" type="button" data-close>Cancel</button><button class="primary" type="submit" ${available.length ? '' : 'disabled'}>Add Selected Pins</button></div></form>`);
    $('.board-close', root).onclick = closeModal; $('[data-close]', root).onclick = closeModal;
    $('#addPinsForm', root).addEventListener('submit', e => { e.preventDefault(); const ids = [...root.querySelectorAll('input[name="addBoardPins"]:checked')].map(input => input.value); const updated = getBoards().map(item => item.id === board.id ? {...item, pinIds:[...(item.pinIds || []), ...ids]} : item); if (saveBoards(updated)) { closeModal(); openBoard(board.id); } });
  }

  $('#createBoardButton').addEventListener('click', openCreateModal); $('#emptyCreateButton').addEventListener('click', openCreateModal); $('#backToBoards').addEventListener('click', renderBoards);
  renderBoards();
})();
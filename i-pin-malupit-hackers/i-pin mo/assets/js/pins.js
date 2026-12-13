const MAX_VIDEO_MB = 2;
const MAX_IMAGE_SIDE = 900; 


/*1. PinStorage */
class PinStorage {

  constructor(email) {
    this.key = 'ipinPins_' + email;
  }

  
  getAll() {
    try {
      const pins = JSON.parse(localStorage.getItem(this.key) || '[]');
      return Array.isArray(pins) ? pins : [];
    } catch (error) {
      console.error('Could not read pins:', error);
      return [];
    }
  }

 
  getByType(type) {
    const pins = this.getAll();
    if (type === 'photo' || type === 'video') {
      return pins.filter(function (pin) {
        return pin.type === type;
      });
    }
    return pins;
  }

 
  add(pin) {
    const pins = this.getAll();
    pins.unshift(pin); // unshift = put the newest pin at the front

    try {
      localStorage.setItem(this.key, JSON.stringify(pins));
      return true;
    } catch (error) {
      // Happens when the ~5 MB browser limit is reached
      console.error('Could not save pin:', error);
      return false;
    }
  }

  saveAll(pins) {
    try {
      localStorage.setItem(this.key, JSON.stringify(pins));
      return true;
    } catch (error) {
      console.error('Could not save pins:', error);
      return false;
    }
  }

  // Change fields of one pin (used by "Edit post")
  update(id, changes) {
    const pins = this.getAll();
    const pin = pins.find(function (item) { return String(item.id) === String(id); });
    if (!pin) return false;
    Object.assign(pin, changes);
    return this.saveAll(pins);
  }

  // Delete one pin (used by "Move to Trash")
  remove(id) {
    const pins = this.getAll().filter(function (item) { return String(item.id) !== String(id); });
    return this.saveAll(pins);
  }
}


/* 2. FileHelper*/
class FileHelper {
  // Read a file and give back a data URL.
  // FileReader is slow, so we use a Promise (the answer arrives later).
  static readAsDataURL(file) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = function () { reject(reader.error); };
      reader.readAsDataURL(file);
    });
  }

  
  static async shrinkImage(file) {
    const dataUrl = await FileHelper.readAsDataURL(file);

    return new Promise(function (resolve, reject) {
      const img = new Image();

      img.onload = function () {
        
        const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);

        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff'; 
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        
        resolve(canvas.toDataURL('image/jpeg', 0.75));
      };

      img.onerror = function () {
        reject(new Error('This image could not be read.'));
      };

      img.src = dataUrl;
    });
  }
}


/* 3. PinGallery */
class PinGallery {
  constructor(storage, galleryElement, emptyElement) {
    this.storage = storage;
    this.gallery = galleryElement;
    this.emptyState = emptyElement;
    this.filter = galleryElement.dataset.pinFilter || 'all';
    this.searchText = ''; 

    
    this.noResults = document.createElement('p');
    this.noResults.className = 'pin-no-results';
    this.noResults.textContent = 'No pins match your search.';
    this.noResults.hidden = true;
    galleryElement.insertAdjacentElement('afterend', this.noResults);
  }


  setSearch(text) {
    this.searchText = text.trim().toLowerCase();
    this.render();
  }


  createCard(pin) {
    const card = document.createElement('article');
    card.className = 'pin-card';

    let media;
    if (pin.type === 'video') {
      media = document.createElement('video');
      // No inline controls on the feed: clicking anywhere on the card opens the
      // pin, where the video plays with its controls (and React / Comment / Share).
      media.controls = false;
      media.muted = true;
      media.playsInline = true;
      media.preload = 'metadata';
    } else {
      media = document.createElement('img');
      media.alt = pin.title;
    }
    media.src = pin.src;
    media.className = 'pin-media';

    const info = document.createElement('div');
    info.className = 'pin-info';

    const title = document.createElement('p');
    title.className = 'pin-title';
    title.textContent = pin.title;

    const badge = document.createElement('span');
    badge.className = 'pin-badge';
    badge.textContent = pin.type === 'video' ? '▷ Video' : '▧ Photo';

    info.append(title, badge);

    // The three-dot menu is only built for the owner of the post
    if (this.isOwner(pin)) card.appendChild(this.createMenuBar(pin, card, info, title));
    card.append(media, info);
    card.addEventListener('click', (event) => {
      if (event.target.closest('.pin-card-top, .pin-edit-form')) return;
      if (window.ipinDetail) window.ipinDetail.open(pin);
    });
    return card;
  }

  // Pins are saved per account, so a pin belongs to the logged-in user unless
  // it names a different owner.
  isOwner(pin) {
    const user = PinApp.getCurrentUser();
    if (!user || !user.email) return false;
    return !pin.owner || String(pin.owner).toLowerCase() === user.email.toLowerCase();
  }

  // Slim strip above the media: the ⋯ button sits in its top-right corner,
  // so it never covers the photo, video or caption.
  createMenuBar(pin, card, info, title) {
    const bar = document.createElement('div');
    bar.className = 'pin-card-top';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pin-menu-btn';
    button.textContent = '⋯';
    button.setAttribute('aria-label', 'Post options');
    button.setAttribute('aria-haspopup', 'menu');
    button.setAttribute('aria-expanded', 'false');
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      if (FloatingMenu.isOpenFor(button)) { FloatingMenu.close(); return; }
      FloatingMenu.open(button, [
        { label: 'Edit post', icon: '✎', onClick: () => this.startEdit(pin, info, title) },
        { label: 'Move to Trash', icon: '🗑', onClick: () => this.confirmDelete(pin) }
      ]);
    });
    bar.appendChild(button);
    return bar;
  }

  startEdit(pin, info, title) {
    const form = document.createElement('form');
    form.className = 'pin-edit-form';
    const input = document.createElement('input');
    input.type = 'text'; input.maxLength = 60; input.required = true;
    input.value = pin.title; input.setAttribute('aria-label', 'Edit caption');
    const actions = document.createElement('div');
    actions.className = 'pin-edit-actions';
    const save = document.createElement('button');
    save.type = 'submit'; save.className = 'primary small'; save.textContent = 'Save';
    const cancel = document.createElement('button');
    cancel.type = 'button'; cancel.className = 'secondary-btn small'; cancel.textContent = 'Cancel';
    actions.append(save, cancel);
    form.append(input, actions);

    info.hidden = true;
    info.insertAdjacentElement('afterend', form);
    input.focus(); input.select();

    const stop = () => { form.remove(); info.hidden = false; };
    cancel.addEventListener('click', stop);
    input.addEventListener('keydown', (event) => { if (event.key === 'Escape') stop(); });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const value = input.value.trim();
      if (!value) { input.focus(); return; }
      if (!this.storage.update(pin.id, { title: value })) {
        Toast.show('Could not save your changes.');
        return;
      }
      pin.title = value;
      Toast.show('Post updated!');
      this.render(); // the new caption shows immediately
    });
  }

  async confirmDelete(pin) {
    const yes = await ConfirmDialog.ask({
      title: 'Move to Trash?',
      message: '"' + pin.title + '" will be permanently deleted from your pins and boards. This cannot be undone.',
      confirmText: 'Move to Trash'
    });
    if (!yes) return;
    if (!this.storage.remove(pin.id)) { Toast.show('Could not delete the post.'); return; }
    PinGallery.cleanUpAfterDelete(pin.id);
    this.render();
    Toast.show('Post moved to trash.');
  }

  // Remove everything that pointed at the deleted pin
  static cleanUpAfterDelete(pinId) {
    const user = PinApp.getCurrentUser();
    if (!user || !user.email) return;
    const email = user.email.toLowerCase();
    try { localStorage.removeItem('ipinSocial_' + email + '_' + pinId); } catch (e) {}
    try {
      const map = JSON.parse(localStorage.getItem('ipinBoardsByUser') || '{}');
      if (map && Array.isArray(map[email])) {
        map[email].forEach(function (board) {
          if (Array.isArray(board.pinIds)) board.pinIds = board.pinIds.filter(function (id) { return String(id) !== String(pinId); });
        });
        localStorage.setItem('ipinBoardsByUser', JSON.stringify(map));
      }
    } catch (e) {}
  }

  render() {
    const allPins = this.storage.getByType(this.filter);

   
    const shownPins = allPins.filter((pin) => {
      return pin.title.toLowerCase().includes(this.searchText);
    });

    this.gallery.innerHTML = ''; 
    shownPins.forEach((pin) => {
      this.gallery.appendChild(this.createCard(pin));
    });

  
    const hasPins = allPins.length > 0;
    if (this.emptyState) this.emptyState.hidden = hasPins;

   
    this.gallery.hidden = shownPins.length === 0;
    this.noResults.hidden = !(hasPins && shownPins.length === 0);
  }
}


/* 4. CreatePinModal
   Step 1: choose Photo or Video  
   Step 2: title + file + Upload */
class CreatePinModal {
  constructor(storage, onSaved) {
    this.storage = storage;
    this.onSaved = onSaved; 
    this.type = null;       
    this.buildHtml();
    this.findElements();
    this.addListeners();
  }

  
  buildHtml() {
    document.body.insertAdjacentHTML('beforeend', `
      <dialog class="pin-modal" id="pinModal">
        <div class="pin-modal-head">
          <h2 id="pinModalTitle">Create a Pin</h2>
          <button type="button" class="pin-close" id="pinClose" aria-label="Close">✕</button>
        </div>

        <!-- Step 1: upload options -->
        <div class="pin-choose" id="pinChoose">
          <p class="pin-hint">What would you like to upload?</p>
          <button type="button" class="pin-choice" data-choice="photo">
            <span class="pin-choice-icon">▧</span>
            <strong>Photo</strong>
            <small>JPG, PNG, GIF or WebP</small>
          </button>
          <button type="button" class="pin-choice" data-choice="video">
            <span class="pin-choice-icon">▷</span>
            <strong>Video</strong>
            <small>MP4 or WebM, up to ${MAX_VIDEO_MB} MB</small>
          </button>
        </div>

        <!-- Step 2: the upload form -->
        <form class="pin-form" id="pinForm" hidden>
          <label>
            Title
            <input type="text" id="pinTitle" maxlength="60" placeholder="Give your pin a title" required>
          </label>
          <label>
            <span id="pinFileLabel">Choose a file</span>
            <input type="file" id="pinFile" required>
          </label>
          <p class="pin-message" id="pinMessage" aria-live="polite"></p>
          <div class="pin-actions">
            <button type="button" class="pin-back" id="pinBack">← Back</button>
            <button type="submit" class="primary" id="pinSubmit">Upload</button>
          </div>
        </form>
      </dialog>
    `);
  }

  // Save shortcuts to the elements we need to change later
  findElements() {
    this.dialog = document.getElementById('pinModal');
    this.titleText = document.getElementById('pinModalTitle');
    this.chooseBox = document.getElementById('pinChoose');
    this.form = document.getElementById('pinForm');
    this.titleInput = document.getElementById('pinTitle');
    this.fileInput = document.getElementById('pinFile');
    this.fileLabel = document.getElementById('pinFileLabel');
    this.message = document.getElementById('pinMessage');
    this.submitButton = document.getElementById('pinSubmit');
    this.backButton = document.getElementById('pinBack');
  }

  
  addListeners() {
    document.getElementById('pinClose').addEventListener('click', () => this.close());

    this.dialog.addEventListener('click', (event) => {
      if (event.target === this.dialog) this.close();
    });

    this.dialog.querySelectorAll('[data-choice]').forEach((button) => {
      button.addEventListener('click', () => {
        this.showForm(button.dataset.choice, true);
      });
    });

    this.backButton.addEventListener('click', () => this.showChoices());
    this.form.addEventListener('submit', (event) => this.handleSubmit(event));
  }

  open(type) {
    this.form.reset();
    this.setMessage('', '');
    if (type === 'photo' || type === 'video') {
      this.showForm(type, false); 
    } else {
      this.showChoices();
    }
    this.dialog.showModal();
  }

  close() {
    this.dialog.close();
  }

  showChoices() {
    this.type = null;
    this.titleText.textContent = 'Create a Pin';
    this.chooseBox.hidden = false;
    this.form.hidden = true;
  }


  showForm(type, canGoBack) {
    this.type = type;
    this.titleText.textContent = type === 'photo' ? 'Upload a photo' : 'Upload a video';
    this.fileLabel.textContent = type === 'photo' ? 'Choose a photo' : 'Choose a video';
    this.fileInput.accept = type === 'photo' ? 'image/*' : 'video/*';
    this.backButton.hidden = !canGoBack;
    this.chooseBox.hidden = true;
    this.form.hidden = false;
    this.setMessage('', '');
  }

  setMessage(text, kind) {
    this.message.textContent = text;
    this.message.className = 'pin-message ' + kind; // kind = "error" or ""
  }

  
  // async/await lets us wait for the file to be read before saving.
  async handleSubmit(event) {
    event.preventDefault(); 

    const file = this.fileInput.files[0];
    const title = this.titleInput.value.trim();

    // Check the input firs
    if (!file) {
      this.setMessage('Please choose a file.', 'error');
      return;
    }
    if (this.type === 'photo' && !file.type.startsWith('image/')) {
      this.setMessage('That is not an image. Please choose a photo.', 'error');
      return;
    }
    if (this.type === 'video' && !file.type.startsWith('video/')) {
      this.setMessage('That is not a video. Please choose a video file.', 'error');
      return;
    }
    if (this.type === 'video' && file.size > MAX_VIDEO_MB * 1024 * 1024) {
      this.setMessage('Video is too big. Please choose one under ' + MAX_VIDEO_MB + ' MB.', 'error');
      return;
    }

    // Read the file and save it 
    this.submitButton.disabled = true;
    this.submitButton.textContent = 'Uploading...';

    try {
      const src = (this.type === 'photo')
        ? await FileHelper.shrinkImage(file)
        : await FileHelper.readAsDataURL(file);

      const pin = {
        id: Date.now(),                       // unique number from the clock
        type: this.type,                      // "photo" or "video"
        title: title,
        owner: (PinApp.getCurrentUser() || {}).email || '',  // who posted it
        src: src,                             // the file written as text
        createdAt: new Date().toISOString()
      };

      if (!this.storage.add(pin)) {
        this.setMessage('Browser storage is full. Try a smaller file.', 'error');
        return;
      }

      this.close();
      this.onSaved(pin); // tell the page a pin was saved (gallery + bell update)
    } catch (error) {
      console.error(error);
      this.setMessage('Sorry, that file could not be uploaded.', 'error');
    } finally {
      // "finally" always runs, whether it worked or failed
      this.submitButton.disabled = false;
      this.submitButton.textContent = 'Upload';
    }
  }
}


/* ==========================================================
   5. NotificationStore
   Same idea as PinStorage, but for notifications.
   Each notification looks like:
     { id, message, createdAt, read }   (read = has the user opened the bell?)
   ========================================================== */
class NotificationStore {
  constructor(email) {
    this.key = 'ipinNotifications_' + email;
  }

  getAll() {
    try {
      const list = JSON.parse(localStorage.getItem(this.key) || '[]');
      return Array.isArray(list) ? list : [];
    } catch (error) {
      return [];
    }
  }

  save(list) {
    try {
      localStorage.setItem(this.key, JSON.stringify(list));
    } catch (error) {
      console.error('Could not save notifications:', error);
    }
  }

  // Add a new (unread) notification at the front of the list
  add(message) {
    const list = this.getAll();
    list.unshift({
      id: Date.now(),
      message: message,
      createdAt: new Date().toISOString(),
      read: false
    });
    this.save(list.slice(0, 20)); // keep only the newest 20
  }

  markAllRead() {
    const list = this.getAll();
    list.forEach(function (item) { item.read = true; });
    this.save(list);
  }

  clear() {
    this.save([]);
  }
}


/* ==========================================================
   6. NotificationBell
   Home already has a bell in its HTML. On the other pages we
   create it with JavaScript, so you don't have to edit them.
   - red number  = how many notifications are unread
   - click bell  = open / close the list (and mark everything read)
   ========================================================== */
class NotificationBell {
  constructor(store) {
    this.store = store;
    this.ready = this.buildBell(); // false if the page has no top bar
    if (!this.ready) return;
    this.render();
    this.addListeners();
  }

  // Find the bell (or create it), then add the dropdown panel next to it
  buildBell() {
    const topbar = document.querySelector('.topbar');
    if (!topbar) return false;

    this.bell = topbar.querySelector('.notification-bell');
    if (!this.bell) {
      this.bell = document.createElement('button');
      this.bell.type = 'button';
      this.bell.className = 'notification-bell';
      this.bell.setAttribute('aria-label', 'Notifications');
      this.bell.textContent = '🔔';
      topbar.appendChild(this.bell);
    }

    this.badge = this.bell.querySelector('.notification-count');
    if (!this.badge) {
      this.badge = document.createElement('span');
      this.badge.className = 'notification-count';
      this.bell.appendChild(this.badge);
    }

    // Put the bell and the panel inside one wrapper so the panel
    // can be positioned right under the bell.
    this.wrap = document.createElement('div');
    this.wrap.className = 'notif-wrap';
    this.bell.parentNode.insertBefore(this.wrap, this.bell);
    this.wrap.appendChild(this.bell);

    this.panel = document.createElement('div');
    this.panel.className = 'notif-panel';
    this.panel.hidden = true;
    this.wrap.appendChild(this.panel);
    return true;
  }

  addListeners() {
    this.bell.addEventListener('click', () => this.toggle());

    // Click anywhere else on the page -> close the panel
    document.addEventListener('click', (event) => {
      if (!this.panel.hidden && !this.wrap.contains(event.target)) this.close();
    });

    // Esc key -> close the panel
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') this.close();
    });
  }

  // Redraw the red number and the list
  render() {
    const list = this.store.getAll();
    const unread = list.filter(function (item) { return !item.read; }).length;

    this.badge.textContent = unread > 9 ? '9+' : unread;
    this.badge.hidden = unread === 0; // hide the red number when it is 0

    this.panel.innerHTML = '';

    const head = document.createElement('div');
    head.className = 'notif-head';
    const heading = document.createElement('h3');
    heading.textContent = 'Notifications';
    const clearButton = document.createElement('button');
    clearButton.type = 'button';
    clearButton.className = 'notif-clear';
    clearButton.textContent = 'Clear all';
    clearButton.addEventListener('click', () => {
      this.store.clear();
      this.render();
    });
    head.append(heading, clearButton);
    this.panel.appendChild(head);

    if (list.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'notif-empty';
      empty.textContent = 'No notifications yet.';
      this.panel.appendChild(empty);
      return;
    }

    const ul = document.createElement('ul');
    ul.className = 'notif-list';
    list.forEach(function (item) {
      const li = document.createElement('li');
      li.className = 'notif-item' + (item.read ? '' : ' unread');
      li.textContent = item.message; // textContent = safe from injected HTML

      const time = document.createElement('small');
      time.textContent = new Date(item.createdAt).toLocaleString();
      li.appendChild(time);
      ul.appendChild(li);
    });
    this.panel.appendChild(ul);
  }

  toggle() {
    if (!this.panel.hidden) {
      this.close();
      return;
    }
    this.render();               // draw the list (unread ones are highlighted)
    this.panel.hidden = false;
    this.store.markAllRead();    // opening the bell = "I have read them"
    this.badge.hidden = true;    // hide the number right away
  }

  close() {
    if (this.ready) this.panel.hidden = true;
  }

  // Call this after adding a new notification
  refresh() {
    if (this.ready) this.render();
  }
}


/* ==========================================================
   7. PinSearch
   Filters the gallery on the page while you type.
   - Home / PinPhotos / PinShows / Profile: results update instantly.
   - Other pages (Boards, Settings): pressing Enter goes to
     Home with ?q=your-words, and Home filters by it.
   ========================================================== */
class PinSearch {
  constructor(gallery) {
    this.gallery = gallery;
    this.form = document.querySelector('.search');
    this.input = this.form ? this.form.querySelector('input[name="q"]') : null;

    // No gallery on this page: leave the normal form alone
    if (!this.gallery || !this.input) return;

    // Did we arrive from another page with ?q=... in the address?
    const fromAddress = new URLSearchParams(window.location.search).get('q');
    if (fromAddress) {
      this.input.value = fromAddress;
      this.gallery.setSearch(fromAddress);
    }

    // "input" fires on every keystroke
    this.input.addEventListener('input', () => {
      this.gallery.setSearch(this.input.value);
    });

    // Pressing Enter: stay on this page instead of reloading
    this.form.addEventListener('submit', (event) => {
      event.preventDefault();
      this.gallery.setSearch(this.input.value);
    });
  }
}


/* ==========================================================
   8. ProfileTabs
   Makes the Pins / Boards / Saved tabs clickable.
   Each tab button has data-tab="name" and each content box has
   data-tab-panel="name". Clicking shows the matching box only.
   ========================================================== */
class ProfileTabs {
  constructor() {
    this.buttons = document.querySelectorAll('[data-tab]');
    this.panels = document.querySelectorAll('[data-tab-panel]');

    this.buttons.forEach((button) => {
      button.addEventListener('click', () => this.show(button.dataset.tab));
    });
  }

  show(name) {
    this.buttons.forEach(function (button) {
      button.classList.toggle('active', button.dataset.tab === name);
    });
    this.panels.forEach(function (panel) {
      panel.hidden = panel.dataset.tabPanel !== name;
    });
  }
}


/* 9. Toast */
class Toast {
  static show(message) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    toast.setAttribute('role', 'status');
    document.body.appendChild(toast);

    // Remove it after 3 seconds
    setTimeout(function () {
      toast.remove();
    }, 3000);
  }
}


/* Small drop-down menu (used by the ⋯ post button). It is placed with
   position:fixed so a card's overflow can never cut it off. */
class FloatingMenu {
  static isOpenFor(anchor) { return !!FloatingMenu.current && FloatingMenu.current.anchor === anchor; }

  static open(anchor, items) {
    FloatingMenu.close();
    const menu = document.createElement('div');
    menu.className = 'floating-menu';
    menu.setAttribute('role', 'menu');
    items.forEach((item) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'floating-menu-item';
      button.setAttribute('role', 'menuitem');
      const icon = document.createElement('span'); icon.className = 'floating-menu-icon'; icon.textContent = item.icon || '';
      const label = document.createElement('span'); label.textContent = item.label;
      button.append(icon, label);
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        FloatingMenu.close();
        item.onClick();
      });
      menu.appendChild(button);
    });
    document.body.appendChild(menu);

    const r = anchor.getBoundingClientRect();
    const vw = document.documentElement.clientWidth, vh = window.innerHeight;
    const w = menu.offsetWidth, h = menu.offsetHeight, m = 8;
    let top = r.bottom + 6;
    if (top + h > vh - m) top = Math.max(m, r.top - h - 6);   // no room below -> open above
    const left = Math.min(Math.max(r.right - w, m), vw - w - m);
    menu.style.top = top + 'px';
    menu.style.left = left + 'px';
    anchor.setAttribute('aria-expanded', 'true');

    const close = () => FloatingMenu.close();
    // Close when the page really moved the button (scroll / rotate), but not on
    // harmless events such as a mobile address bar showing or hiding.
    const start = anchor.getBoundingClientRect();
    const moved = () => {
      const now = anchor.getBoundingClientRect();
      if (Math.abs(now.top - start.top) > 2 || Math.abs(now.left - start.left) > 2) close();
    };
    const onDown = (event) => { if (!menu.contains(event.target) && !anchor.contains(event.target)) close(); };
    const onKey = (event) => { if (event.key === 'Escape') { close(); anchor.focus(); } };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', moved, true);
    window.addEventListener('resize', moved);
    FloatingMenu.current = { menu, anchor, cleanup() {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', moved, true);
      window.removeEventListener('resize', moved);
    } };
    menu.querySelector('button').focus({ preventScroll: true });
  }

  static close() {
    const current = FloatingMenu.current;
    if (!current) return;
    FloatingMenu.current = null;
    current.cleanup();
    current.menu.remove();
    current.anchor.setAttribute('aria-expanded', 'false');
  }
}
FloatingMenu.current = null;

/* "Are you sure?" window that follows the site theme.
   ConfirmDialog.ask({...}) resolves to true (confirmed) or false. */
class ConfirmDialog {
  static ask({ title, message, confirmText }) {
    return new Promise((resolve) => {
      const previous = document.activeElement;
      const backdrop = document.createElement('div');
      backdrop.className = 'ipin-confirm-backdrop';
      backdrop.innerHTML = `
        <div class="ipin-confirm" role="alertdialog" aria-modal="true" aria-labelledby="ipinConfirmTitle" aria-describedby="ipinConfirmText">
          <h3 id="ipinConfirmTitle"></h3>
          <p id="ipinConfirmText"></p>
          <div class="ipin-confirm-actions">
            <button type="button" class="secondary-btn" data-cancel>Cancel</button>
            <button type="button" class="primary" data-ok></button>
          </div>
        </div>`;
      backdrop.querySelector('h3').textContent = title || 'Are you sure?';
      backdrop.querySelector('p').textContent = message || '';
      backdrop.querySelector('[data-ok]').textContent = confirmText || 'Delete';
      document.body.appendChild(backdrop);

      const finish = (answer) => {
        document.removeEventListener('keydown', onKey, true);
        backdrop.remove();
        if (previous && previous.focus && document.contains(previous)) previous.focus({ preventScroll: true });
        resolve(answer);
      };
      const onKey = (event) => {
        if (event.key === 'Escape') { event.stopImmediatePropagation(); finish(false); }
      };
      document.addEventListener('keydown', onKey, true);
      backdrop.addEventListener('click', (event) => { if (event.target === backdrop) finish(false); });
      backdrop.querySelector('[data-cancel]').addEventListener('click', () => finish(false));
      backdrop.querySelector('[data-ok]').addEventListener('click', () => finish(true));
      backdrop.querySelector('[data-cancel]').focus();
    });
  }
}

/* Helpers for showing a user's *current* name (so a renamed user is updated
   on old comments too) and their profile picture. */
function ipinAccounts() {
  try { const list = JSON.parse(localStorage.getItem('ipinAccounts') || '[]'); return Array.isArray(list) ? list : []; }
  catch (e) { return []; }
}
function ipinDisplayName(email, fallback) {
  const key = (email || '').toLowerCase();
  const account = key ? ipinAccounts().find(function (a) { return (a.email || '').toLowerCase() === key; }) : null;
  return (account && account.name) || fallback || 'User';
}
function ipinAvatar(email, name) {
  const box = document.createElement('span');
  box.className = 'cmt-avatar';
  let photo = null;
  try { photo = email ? localStorage.getItem('ipinProfilePhoto_' + email.toLowerCase()) : null; } catch (e) {}
  if (photo) { const img = document.createElement('img'); img.src = photo; img.alt = ''; box.appendChild(img); }
  else box.textContent = (name || '?').trim().charAt(0).toUpperCase();
  return box;
}

/* Pin detail: opens when a PinPhoto / PinShow is clicked.
   Shows the media with a React / Comment / Share bar underneath.
   Reactions and comments are saved per pin in localStorage. */
const REACTIONS = [
  { key: 'love',  label: 'Love'  },
  { key: 'happy', label: 'Happy' },
  { key: 'sad',   label: 'Sad'   },
  { key: 'angry', label: 'Angry' }
];
const REACTION_PATH = '../assets/images/reactions/';
const ICON_ATTRS = 'viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
const ICON_REACT = `<svg ${ICON_ATTRS}><circle cx="12" cy="12" r="9"/><path d="M8.5 14.5c.9 1.2 2.1 1.8 3.5 1.8s2.6-.6 3.5-1.8"/><path d="M9 9.5h.01M15 9.5h.01"/></svg>`;
const ICON_COMMENT = `<svg ${ICON_ATTRS}><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.5-4.7A8 8 0 1 1 21 12z"/></svg>`;
const ICON_SHARE = `<svg ${ICON_ATTRS}><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7"/><path d="M16 6l-4-4-4 4"/><path d="M12 2v13"/></svg>`;

class PinDetailModal {
  constructor(email) {
    this.email = (email || 'guest').toLowerCase();
    this.pin = null;
    this.popupOpen = false;
    this.replyTarget = null;

    this.backdrop = document.createElement('div');
    this.backdrop.className = 'pin-detail-backdrop';
    this.backdrop.hidden = true;
    this.backdrop.innerHTML = `
      <section class="pin-detail" role="dialog" aria-modal="true" aria-labelledby="detailTitle">
        <div class="pin-detail-head"><h2 id="detailTitle"></h2><button class="detail-close" type="button">✕ Close</button></div>
        <p class="pin-byline" id="detailByline"></p>
        <div id="detailMedia"></div>
        <div class="reaction-summary" id="detailSummary" aria-live="polite" hidden></div>
        <div class="pin-action-bar" role="group" aria-label="Post actions">
          <button type="button" class="pin-action" data-action="react" aria-haspopup="true" aria-expanded="false">
            <span class="pin-action-icon" data-react-icon>${ICON_REACT}</span><span data-react-label>React</span>
          </button>
          <button type="button" class="pin-action" data-action="comment">
            <span class="pin-action-icon">${ICON_COMMENT}</span><span>Comment</span><b class="pin-action-count" data-comment-count hidden></b>
          </button>
          <button type="button" class="pin-action" data-action="share">
            <span class="pin-action-icon">${ICON_SHARE}</span><span>Share</span>
          </button>
        </div>
        <div id="detailCommentsBox">
          <h3>Comments</h3><div class="comment-list" id="detailComments"></div>
          <form class="comment-form" id="detailCommentForm"><input id="detailCommentInput" maxlength="500" placeholder="Write a comment..." required><button class="comment-submit" type="submit">Post</button></form>
        </div>
      </section>
      <div class="reaction-popup" id="reactionPopup" role="menu" aria-label="Choose a reaction" hidden>
        ${REACTIONS.map(r => `<button type="button" class="reaction-option" role="menuitem" data-reaction="${r.key}" data-label="${r.label}" aria-label="${r.label}" title="${r.label}"><img src="${REACTION_PATH}${r.key}.png" alt="${r.label}" draggable="false"></button>`).join('')}
      </div>`;
    document.body.appendChild(this.backdrop);

    const $ = selector => this.backdrop.querySelector(selector);
    this.panel = $('.pin-detail');
    this.popup = $('#reactionPopup');
    this.reactBtn = $('[data-action="react"]');
    this.reactIcon = $('[data-react-icon]');
    this.reactLabel = $('[data-react-label]');
    this.commentBtn = $('[data-action="comment"]');
    this.shareBtn = $('[data-action="share"]');
    this.commentCount = $('[data-comment-count]');
    this.commentsBox = $('#detailCommentsBox');
    this.commentInput = $('#detailCommentInput');

    $('.detail-close').addEventListener('click', () => this.close());

    // One click handler: closes the pop-up on an outside click, and only
    // closes the whole window when the dark backdrop itself is clicked.
    this.backdrop.addEventListener('click', e => {
      const outsidePopup = this.popupOpen && !this.popup.contains(e.target) && !this.reactBtn.contains(e.target);
      if (outsidePopup) this.closePopup();
      if (e.target === this.backdrop && !outsidePopup) this.close();
    });

    document.addEventListener('keydown', e => {
      if (this.backdrop.hidden || e.key !== 'Escape') return;
      if (this.popupOpen) { this.closePopup(true); } else { this.close(); }
    });

    this.reactBtn.addEventListener('click', () => (this.popupOpen ? this.closePopup() : this.openPopup()));
    this.popup.querySelectorAll('[data-reaction]').forEach(button => {
      button.addEventListener('click', () => {
        this.react(button.dataset.reaction);
        this.closePopup(true);
        this.pulseReactButton();
      });
    });
    this.popup.addEventListener('keydown', e => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const items = [...this.popup.querySelectorAll('[data-reaction]')];
      const next = (items.indexOf(document.activeElement) + (e.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length;
      items[next].focus(); e.preventDefault();
    });

    this.commentBtn.addEventListener('click', () => this.focusComments());
    this.shareBtn.addEventListener('click', () => this.share());

    // Keep the pop-up attached to the React button when the layout changes
    window.addEventListener('resize', () => { if (this.popupOpen) this.positionPopup(); });
    window.addEventListener('storage', e => { if (e.key === 'ipinAccounts') this.refreshNames(); });
    this.panel.addEventListener('scroll', () => { if (this.popupOpen) this.positionPopup(); });

    $('#detailCommentForm').addEventListener('submit', e => {
      e.preventDefault();
      const value = this.commentInput.value.trim(); if (!value) return;
      const data = this.read();
      data.comments.push({ id: PinDetailModal.newId('c'), text: value, author: PinApp.getCurrentUser()?.name || 'You',
        authorEmail: this.email, createdAt: new Date().toISOString(), replies: [] });
      this.write(data); this.commentInput.value = ''; this.renderSocial(data);
    });
  }

  storageKey() { return 'ipinSocial_' + this.email + '_' + this.pin.id; }
  read() {
    try {
      const d = JSON.parse(localStorage.getItem(this.storageKey()) || '{}');
      // Older comments have no id / replies yet -> give them stable ones
      const comments = (Array.isArray(d.comments) ? d.comments : []).map((c, i) => {
        const replies = (Array.isArray(c.replies) ? c.replies : []).map((r, j) => {
          return Object.assign({}, r, { authorEmail: r.authorEmail || this.email, id: r.id || 'r' + i + '-' + j + '-' + (Date.parse(r.createdAt) || 0) });
        });
        return Object.assign({}, c, { authorEmail: c.authorEmail || this.email, id: c.id || 'c' + i + '-' + (Date.parse(c.createdAt) || 0), replies: replies });
      });
      return { reactions: d.reactions || {}, comments: comments };
    }
    catch(e) { return { reactions: {}, comments: [] }; }
  }
  write(data) { try { localStorage.setItem(this.storageKey(), JSON.stringify(data)); } catch(e) { Toast.show('Browser storage is full.'); } }

  react(kind) {
    const data = this.read();
    const old = data.reactions[this.email];
    if (old === kind) delete data.reactions[this.email]; else data.reactions[this.email] = kind;
    this.write(data); this.renderSocial(data);
  }

  /* ---- Reaction pop-up (only opened by the React button) ---- */
  openPopup() {
    this.popup.hidden = false;
    this.popupOpen = true;
    this.reactBtn.setAttribute('aria-expanded', 'true');
    this.positionPopup();
    this.popup.classList.remove('show'); void this.popup.offsetWidth; this.popup.classList.add('show');
    const selected = this.popup.querySelector('.selected') || this.popup.querySelector('[data-reaction]');
    selected.focus({ preventScroll: true });
  }

  closePopup(returnFocus) {
    if (!this.popupOpen) return;
    this.popupOpen = false;
    this.popup.hidden = true;
    this.popup.classList.remove('show');
    this.reactBtn.setAttribute('aria-expanded', 'false');
    if (returnFocus) this.reactBtn.focus({ preventScroll: true });
  }

  // Puts the pop-up above the React button; flips below, or beside, when
  // there is no room, and always keeps it fully on screen.
  positionPopup() {
    const b = this.reactBtn.getBoundingClientRect();
    const pr = this.panel.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    // The button scrolled out of view inside the window -> just close
    if (b.bottom < Math.max(0, pr.top) || b.top > Math.min(vh, pr.bottom)) { this.closePopup(); return; }

    const pw = this.popup.offsetWidth, ph = this.popup.offsetHeight;
    const gap = 10, margin = 8, tip = 30; // tip = room for the name tooltip
    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));
    let place, top, left = b.left;

    if (b.top - margin >= ph + gap + tip) { place = 'top'; top = b.top - ph - gap; }
    else if (vh - b.bottom - margin >= ph + gap + tip) { place = 'bottom'; top = b.bottom + gap; }
    else {
      place = 'side';
      top = clamp(b.top + b.height / 2 - ph / 2, margin, vh - ph - margin);
      left = (b.right + gap + pw <= vw - margin) ? b.right + gap : b.left - gap - pw;
    }
    left = clamp(left, margin, vw - pw - margin);

    this.popup.dataset.place = place;
    this.popup.style.left = left + 'px';
    this.popup.style.top = top + 'px';
    this.popup.style.setProperty('--arrow-x', clamp(b.left + b.width / 2 - left, 16, pw - 16) + 'px');
  }

  pulseReactButton() {
    const img = this.reactIcon.querySelector('img');
    if (!img) return;
    img.classList.remove('pop'); void img.offsetWidth; img.classList.add('pop');
  }

  /* ---- Comment and Share ---- */
  focusComments() {
    this.commentsBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    this.commentInput.focus({ preventScroll: true });
    this.commentsBox.classList.remove('flash'); void this.commentsBox.offsetWidth; this.commentsBox.classList.add('flash');
  }

  async share() {
    if (!this.pin) return;
    const url = new URL(window.location.href);
    url.search = ''; url.hash = '';
    url.searchParams.set('pin', this.pin.id);
    const link = url.toString();

    if (navigator.share) {
      try { await navigator.share({ title: this.pin.title, text: 'Check out "' + this.pin.title + '" on i-Pin', url: link }); return; }
      catch (err) { if (err && err.name === 'AbortError') return; }
    }
    Toast.show(await PinDetailModal.copyText(link) ? 'Link copied to clipboard!' : 'Could not copy the link.');
  }

  static async copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* fall back below */ }
    const box = document.createElement('textarea');
    box.value = text; box.setAttribute('readonly', '');
    box.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
    document.body.appendChild(box); box.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) {}
    box.remove();
    return ok;
  }


  renderByline() {
    const box = this.backdrop.querySelector('#detailByline');
    if (!this.pin) return;
    const email = this.pin.owner || this.email;
    box.textContent = 'Posted by ' + ipinDisplayName(email, (PinApp.getCurrentUser() || {}).name);
  }

  // Another tab renamed the user: redraw names here without a refresh
  refreshNames() {
    if (this.backdrop.hidden || !this.pin) return;
    this.renderByline();
    this.renderSocial(this.read());
  }

  /* ---- Comments with replies ---- */
  static newId(prefix) { return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  // A comment / reply is yours when you wrote it. (Comments saved before
  // accounts were recorded live in this user's own storage, so they are yours.)
  isMine(entry) { return !entry.authorEmail || String(entry.authorEmail).toLowerCase() === this.email; }

  renderComments(data) {
    const list = this.backdrop.querySelector('#detailComments');
    list.innerHTML = '';
    if (!data.comments.length) { list.textContent = 'No comments yet. Be the first to comment!'; return; }
    data.comments.forEach(comment => {
      const thread = document.createElement('div'); thread.className = 'cmt-thread';
      thread.appendChild(this.buildEntry(comment, comment, false));
      if (this.replyTarget && this.replyTarget.entryId === comment.id) thread.appendChild(this.buildReplyForm(comment));
      if (comment.replies.length) {
        const replies = document.createElement('div'); replies.className = 'cmt-replies';
        comment.replies.forEach(reply => {
          replies.appendChild(this.buildEntry(reply, comment, true));
          if (this.replyTarget && this.replyTarget.entryId === reply.id) replies.appendChild(this.buildReplyForm(comment));
        });
        thread.appendChild(replies);
      }
      list.appendChild(thread);
    });
  }

  buildEntry(entry, parent, isReply) {
    const name = ipinDisplayName(entry.authorEmail, entry.author);
    const row = document.createElement('div'); row.className = 'cmt' + (isReply ? ' cmt-reply' : '');
    row.dataset.id = entry.id;

    const body = document.createElement('div'); body.className = 'cmt-body';
    const bubble = document.createElement('div'); bubble.className = 'cmt-bubble';
    const author = document.createElement('b'); author.className = 'cmt-author'; author.textContent = name;
    const text = document.createElement('div'); text.className = 'cmt-text';
    if (isReply && entry.replyToName) {
      const to = document.createElement('span'); to.className = 'cmt-replyto';
      to.textContent = '@' + ipinDisplayName(entry.replyToEmail, entry.replyToName);
      text.append(to, ' ');
    }
    text.append(document.createTextNode(entry.text));
    bubble.append(author, text);

    const meta = document.createElement('div'); meta.className = 'cmt-meta';
    const time = document.createElement('time');
    time.textContent = new Date(entry.createdAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
    const reply = document.createElement('button'); reply.type = 'button'; reply.className = 'cmt-link'; reply.textContent = 'Reply';
    reply.addEventListener('click', () => this.toggleReply(entry, parent, name));
    meta.append(time, reply);
    if (this.isMine(entry)) {
      const del = document.createElement('button'); del.type = 'button'; del.className = 'cmt-link cmt-delete'; del.textContent = 'Delete';
      del.addEventListener('click', () => this.deleteEntry(entry, parent, isReply));
      meta.appendChild(del);
    }
    body.append(bubble, meta);
    row.append(ipinAvatar(entry.authorEmail || this.email, name), body);
    return row;
  }

  toggleReply(entry, parent, name) {
    if (this.replyTarget && this.replyTarget.entryId === entry.id) this.replyTarget = null;
    else this.replyTarget = { entryId: entry.id, parentId: parent.id, name: name, email: entry.authorEmail || this.email };
    this.renderComments(this.read());
    const input = this.backdrop.querySelector('.cmt-reply-form input');
    if (input) input.focus({ preventScroll: false });
  }

  buildReplyForm(parent) {
    const target = this.replyTarget;
    const form = document.createElement('form'); form.className = 'cmt-reply-form';
    const label = document.createElement('div'); label.className = 'cmt-replying';
    const who = document.createElement('b'); who.textContent = '@' + target.name;
    label.append('Replying to ', who);
    const row = document.createElement('div'); row.className = 'cmt-reply-row';
    const input = document.createElement('input'); input.maxLength = 500; input.required = true;
    input.placeholder = 'Write a reply...'; input.setAttribute('aria-label', 'Write a reply to ' + target.name);
    const post = document.createElement('button'); post.type = 'submit'; post.className = 'comment-submit'; post.textContent = 'Post';
    const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'cmt-link'; cancel.textContent = 'Cancel';
    cancel.addEventListener('click', () => { this.replyTarget = null; this.renderComments(this.read()); });
    input.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); cancel.click(); } });
    row.append(input, post, cancel);
    form.append(label, row);
    form.addEventListener('submit', e => {
      e.preventDefault();
      const value = input.value.trim(); if (!value) return;
      const data = this.read();
      const owner = data.comments.find(c => c.id === parent.id);
      if (!owner) return;
      owner.replies.push({ id: PinDetailModal.newId('r'), text: value, author: PinApp.getCurrentUser()?.name || 'You',
        authorEmail: this.email, replyToName: target.name, replyToEmail: target.email, createdAt: new Date().toISOString() });
      this.replyTarget = null;
      this.write(data); this.renderSocial(data);
    });
    return form;
  }

  async deleteEntry(entry, parent, isReply) {
    if (!this.isMine(entry)) return; // never delete other people's comments
    const extra = !isReply && parent.replies.length
      ? ' Its ' + parent.replies.length + (parent.replies.length === 1 ? ' reply' : ' replies') + ' will be deleted too.' : '';
    const yes = await ConfirmDialog.ask({
      title: isReply ? 'Delete reply?' : 'Delete comment?',
      message: 'This will be permanently deleted.' + extra,
      confirmText: 'Delete'
    });
    if (!yes) return;
    const data = this.read();
    if (isReply) {
      const owner = data.comments.find(c => c.id === parent.id);
      if (owner) owner.replies = owner.replies.filter(r => r.id !== entry.id);
    } else {
      data.comments = data.comments.filter(c => c.id !== entry.id);
    }
    if (this.replyTarget) this.replyTarget = null;
    this.write(data); this.renderSocial(data);
    Toast.show(isReply ? 'Reply deleted.' : 'Comment deleted.');
  }

  /* ---- Drawing ---- */
  renderSocial(data) {
    const counts = {};
    REACTIONS.forEach(r => { counts[r.key] = 0; });
    Object.values(data.reactions || {}).forEach(kind => { if (counts[kind] !== undefined) counts[kind]++; });
    const mine = data.reactions[this.email];

    // React button shows your reaction (picture + name) or the plain "React"
    this.reactIcon.innerHTML = '';
    if (mine && counts[mine] !== undefined) {
      const img = document.createElement('img');
      img.src = REACTION_PATH + mine + '.png'; img.alt = '';
      this.reactIcon.appendChild(img);
      this.reactLabel.textContent = REACTIONS.find(r => r.key === mine).label;
    } else {
      this.reactIcon.innerHTML = ICON_REACT;
      this.reactLabel.textContent = 'React';
    }
    this.reactBtn.classList.toggle('active', !!mine);
    this.reactBtn.dataset.mine = mine || '';

    this.popup.querySelectorAll('[data-reaction]').forEach(button => {
      const on = mine === button.dataset.reaction;
      button.classList.toggle('selected', on);
      button.setAttribute('aria-checked', on);
    });

    // Small summary row: one chip per reaction that has been used
    const summary = this.backdrop.querySelector('#detailSummary');
    summary.innerHTML = '';
    REACTIONS.filter(r => counts[r.key] > 0).forEach(r => {
      const chip = document.createElement('span'); chip.className = 'reaction-chip' + (mine === r.key ? ' mine' : '');
      chip.title = r.label;
      const img = document.createElement('img'); img.src = REACTION_PATH + r.key + '.png'; img.alt = r.label;
      const num = document.createElement('b'); num.textContent = counts[r.key];
      chip.append(img, num); summary.appendChild(chip);
    });
    summary.hidden = !summary.children.length;

    this.renderComments(data);
    const total = data.comments.reduce(function (sum, c) { return sum + 1 + c.replies.length; }, 0);
    this.commentCount.textContent = total; this.commentCount.hidden = total === 0;

    if (this.popupOpen) this.positionPopup(); // the bar can grow when the summary row appears
  }

  open(pin) {
    this.pin = pin;
    this.replyTarget = null;
    this.closePopup();
    this.backdrop.querySelector('#detailTitle').textContent = pin.title;
    this.pin = pin; this.renderByline();
    const mediaBox = this.backdrop.querySelector('#detailMedia'); mediaBox.innerHTML = '';
    const media = document.createElement(pin.type === 'video' ? 'video' : 'img');
    media.src = pin.src; media.className = 'pin-detail-media';
    if (pin.type === 'video') { media.controls = true; media.autoplay = true; } else media.alt = pin.title;
    mediaBox.appendChild(media);
    this.renderSocial(this.read());
    this.backdrop.hidden = false;
    this.panel.scrollTop = 0;
  }
  close() { this.closePopup(); const video = this.backdrop.querySelector('video'); if (video) video.pause(); this.backdrop.hidden = true; }
}

/* 10. PinApp */
class PinApp {
  // Who is logged in? (login saves this in sessionStorage)
  static getCurrentUser() {
    try {
      return JSON.parse(sessionStorage.getItem('ipinCurrentUser') || 'null');
    } catch (error) {
      return null;
    }
  }

  constructor() {
    const user = PinApp.getCurrentUser();
    if (!user) return; 

    this.storage = new PinStorage(user.email);
    window.ipinDetail = new PinDetailModal(user.email);

    const galleryElement = document.getElementById('pinGallery');
    const emptyElement = document.getElementById('emptyState');
    this.gallery = galleryElement
      ? new PinGallery(this.storage, galleryElement, emptyElement)
      : null;

    this.notifications = new NotificationStore(user.email);
    this.bell = new NotificationBell(this.notifications);
    this.sendWelcomeOnce(user);

    this.modal = new CreatePinModal(this.storage, (pin) => {
      if (this.gallery) this.gallery.render();

      const kind = pin.type === 'video' ? 'video' : 'photo';
      this.notifications.add('Your ' + kind + ' "' + pin.title + '" was added.');
      this.bell.refresh();
      Toast.show('Your ' + kind + ' was added!');
    });

    this.connectButtons();
    if (this.gallery) this.gallery.render();

    new PinSearch(this.gallery);
    new ProfileTabs();
    this.openSharedPin();
  }

  // A shared link looks like page.html?pin=123 -> open that pin right away
  openSharedPin() {
    const wanted = new URLSearchParams(window.location.search).get('pin');
    if (!wanted) return;
    const pin = this.storage.getAll().find(function (item) { return String(item.id) === wanted; });
    if (pin) window.ipinDetail.open(pin);
  }

  sendWelcomeOnce(user) {
    const flag = 'ipinWelcomed_' + user.email;
    try {
      if (localStorage.getItem(flag)) return;
      localStorage.setItem(flag, 'yes');
    } catch (error) {
      return;
    }
    this.notifications.add('Welcome to i-Pin, ' + (user.name || 'friend') +
      '! Tap Create a Pin to add your first photo or video.');
    this.bell.refresh();
  }

  connectButtons() {
    document.querySelectorAll('[data-open-create]').forEach((button) => {
      button.addEventListener('click', (event) => {
        event.preventDefault(); 
        this.modal.open(button.dataset.openCreate);
      });
    });
  }
}

document.addEventListener('DOMContentLoaded', function () {
  new PinApp();
});

// A rename made in another tab/window: update this tab's login info and name spots immediately
window.addEventListener('storage', function (event) {
  if (event.key !== 'ipinAccounts') return;
  const user = PinApp.getCurrentUser();
  if (!user || !user.email) return;
  const account = ipinAccounts().find(function (a) { return (a.email || '').toLowerCase() === user.email.toLowerCase(); });
  if (!account || account.name === user.name) return;
  user.name = account.name;
  try { sessionStorage.setItem('ipinCurrentUser', JSON.stringify(user)); } catch (e) {}
  const profileName = document.getElementById('profileName');
  if (profileName) profileName.textContent = account.name;
  const avatar = document.getElementById('profileAvatar');
  if (avatar && !avatar.querySelector('img')) avatar.textContent = account.name.trim().charAt(0).toUpperCase();
  const settingsText = document.querySelector('[data-user-text], #userText');
  if (settingsText) settingsText.textContent = 'Logged in as ' + account.name + ' (' + user.email + ')';
});
(function () {
  const grid = document.getElementById('homeBoardsGrid');
  const empty = document.getElementById('homeBoardsEmpty');
  if (!grid || !empty) return;

  let user = null;
  try { user = JSON.parse(sessionStorage.getItem('ipinCurrentUser') || 'null'); } catch (e) {}
  if (!user || !user.email) return;

  let map = {};
  try { map = JSON.parse(localStorage.getItem('ipinBoardsByUser') || '{}') || {}; } catch (e) {}
  const boards = Array.isArray(map[user.email.toLowerCase()]) ? map[user.email.toLowerCase()] : [];

  empty.hidden = boards.length > 0;
  grid.hidden = boards.length === 0;

  boards.slice(0, 4).forEach(function (b) {
    const card = document.createElement('a');
    card.className = 'board-card';
    card.href = 'boards.html';
    const info = document.createElement('div');
    info.className = 'board-info';
    const title = document.createElement('h3');
    title.textContent = b.name;
    const count = document.createElement('p');
    const n = (b.pinIds || []).length;
    count.textContent = n + (n === 1 ? ' Pin' : ' Pins');
    info.append(title, count);
    card.appendChild(info);
    grid.appendChild(card);
  });
})();
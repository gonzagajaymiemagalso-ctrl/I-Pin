/* Shows the saved profile photo (or the first letter) in the Settings avatar circle. */
(function () {
  'use strict';

  function currentUser() {
    try { return JSON.parse(sessionStorage.getItem('ipinCurrentUser') || 'null'); }
    catch (e) { return null; }
  }

  function accountName(email, fallback) {
    try {
      var list = JSON.parse(localStorage.getItem('ipinAccounts') || '[]');
      var found = Array.isArray(list) && list.find(function (a) {
        return (a.email || '').toLowerCase() === email;
      });
      return (found && found.name) || fallback || '?';
    } catch (e) { return fallback || '?'; }
  }

  function render() {
    var user = currentUser();
    if (!user || !user.email) return;
    var email = user.email.toLowerCase();

    var photo = null;
    try { photo = localStorage.getItem('ipinProfilePhoto_' + email); } catch (e) {}
    var letter = accountName(email, user.name).trim().charAt(0).toUpperCase() || '?';

    document.querySelectorAll('.st-avatar').forEach(function (box) {
      box.innerHTML = '';
      box.style.overflow = 'hidden';
      if (photo) {
        var img = document.createElement('img');
        img.src = photo;
        img.alt = 'Profile picture';
        img.style.cssText = 'width:100%;height:100%;object-fit:cover;border-radius:50%;display:block;';
        box.appendChild(img);
      } else {
        box.textContent = letter;
      }
    });
  }

  // Update right away if the photo / name changes in another tab
  window.addEventListener('storage', function (e) {
    if (!e.key) return;
    if (e.key.indexOf('ipinProfilePhoto_') === 0 || e.key === 'ipinAccounts') render();
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render);
  else render();
})();

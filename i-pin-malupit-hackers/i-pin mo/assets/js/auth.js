/* i-Pin demo authentication */
(function () {
  'use strict';

  function showMessage(element, text, type) {
    if (!element) return;
    element.textContent = text;
    element.className = 'auth-message show ' + type;
  }

  function getAccounts() {
    try {
      const accounts = JSON.parse(
        localStorage.getItem('ipinAccounts') || '[]'
      );
      return Array.isArray(accounts) ? accounts : [];
    } catch (error) {
      console.error(error);
      return [];
    }
  }

  function getCurrentUser() {
    try { return JSON.parse(sessionStorage.getItem('ipinCurrentUser') || 'null'); }
    catch (error) { return null; }
  }

  function updateAuthUI() {
    const user = getCurrentUser();
    document.querySelectorAll('[data-auth-guest]').forEach(el => el.hidden = !!user);
    document.querySelectorAll('[data-auth-user]').forEach(el => el.hidden = !user);

    const name = document.getElementById('profileName');
    const email = document.getElementById('profileEmail');
    const avatar = document.getElementById('profileAvatar');
    const title = document.getElementById('profileEmptyTitle');
    const description = document.getElementById('profileEmptyText');
    if (user) {
      if (name) name.textContent = user.name || 'My Profile';
      if (email) email.textContent = user.email || '';
      if (avatar) avatar.textContent = (user.name || '?').trim().charAt(0).toUpperCase();
      if (title) title.textContent = 'Welcome to your profile';
      if (description) description.textContent = 'Your pins and boards will appear here as you add them.';
    }
  }

  function init() {
    updateAuthUI();

    const logoutButton = document.getElementById('logoutButton');
    if (logoutButton) {
      logoutButton.addEventListener('click', function () {
        sessionStorage.removeItem('ipinCurrentUser');
        window.location.href = '../index.html';
      });
    }

    // Show or hide password
    document.querySelectorAll('[data-toggle-password]').forEach(function (button) {
      button.addEventListener('click', function () {
        const input = document.getElementById(button.dataset.togglePassword);
        if (!input) return;

        const showing = input.type === 'password';
        input.type = showing ? 'text' : 'password';
        button.textContent = showing ? 'Hide' : 'Show';
      });
    });

    // SIGN UP
    const signupForm = document.getElementById('signupForm');

    if (signupForm) {
      signupForm.addEventListener('submit', function (event) {
        event.preventDefault();

        const name = document.getElementById('signupName').value.trim();
        const email = document.getElementById('signupEmail').value.trim().toLowerCase();
        const password = document.getElementById('signupPassword').value;
        const confirmPassword = document.getElementById('confirmPassword').value;
        const message = document.getElementById('signupMessage');

        const accounts = getAccounts();

        if (password.length < 8) {
          showMessage(message, 'Password must be at least 8 characters.', 'error');
          return;
        }

        if (password !== confirmPassword) {
          showMessage(message, 'Passwords do not match.', 'error');
          return;
        }

        if (accounts.some(account => account.email === email)) {
          showMessage(message, 'Account already exists. Please log in.', 'error');
          return;
        }

        accounts.push({ name, email, password });

        try {
          localStorage.setItem('ipinAccounts', JSON.stringify(accounts));
        } catch (error) {
          showMessage(message, 'Unable to save account. Please enable browser storage.', 'error');
          return;
        }

        showMessage(message, 'Account created! Redirecting...', 'success');

        setTimeout(function () {
          window.location.href = 'login.html';
        }, 1000);
      });
    }

    // LOG IN
    const loginForm = document.getElementById('loginForm');

    if (loginForm) {
      loginForm.addEventListener('submit', function (event) {
        event.preventDefault();

        const email = document.getElementById('loginEmail').value.trim().toLowerCase();
        const password = document.getElementById('loginPassword').value;
        const message = document.getElementById('loginMessage');

        const account = getAccounts().find(function (user) {
          return user.email === email && user.password === password;
        });

        if (!account) {
          showMessage(message, 'Incorrect email or password. Please sign up first.', 'error');
          return;
        }

        sessionStorage.setItem('ipinCurrentUser', JSON.stringify({
          name: account.name,
          email: account.email
        }));

        showMessage(message, 'Login successful! Redirecting...', 'success');

        setTimeout(function () {
          window.location.href = 'home.html';
        }, 700);
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
(function () {
  const KEY = 'ipinTheme';

  function applyTheme(theme) {
    const value = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', value);
    try { localStorage.setItem(KEY, value); } catch (e) {}

    const toggle = document.getElementById('themeSwitch');
    if (toggle) toggle.checked = value === 'dark';
  }

  let saved = 'light';
  try { saved = localStorage.getItem(KEY) || 'light'; } catch (e) {}
  applyTheme(saved);

  document.addEventListener('change', event => {
    if (event.target && event.target.id === 'themeSwitch') {
      applyTheme(event.target.checked ? 'dark' : 'light');
    }
  });

  window.addEventListener('storage', event => {
    if (event.key === KEY) applyTheme(event.newValue || 'light');
  });
})();
const button = document.querySelector('#theme');
const key = 'kanon-marketing-theme';
const preference = matchMedia('(prefers-color-scheme: dark)');
let choice;
try { choice = localStorage.getItem(key); } catch {}
function applyTheme() {
  const theme = choice === 'dark' || choice === 'light' ? choice : preference.matches ? 'dark' : 'light';
  document.documentElement.style.colorScheme = theme;
  button.textContent = theme === 'dark' ? '浅色' : '深色';
  button.setAttribute('aria-label', `切换到${button.textContent}阅读模式`);
  button.hidden = false;
}
button.addEventListener('click', () => {
  choice = document.documentElement.style.colorScheme === 'dark' ? 'light' : 'dark';
  applyTheme();
  try { localStorage.setItem(key, choice); } catch {}
});
preference.addEventListener('change', applyTheme);
applyTheme();
function revealStep() {
  const target = document.getElementById(location.hash.slice(1));
  if (target instanceof HTMLDetailsElement) target.open = true;
}
window.addEventListener('hashchange', revealStep);
revealStep();

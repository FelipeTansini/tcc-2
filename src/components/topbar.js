export function renderTopbar({ title, subtitle }) {
  const el = document.createElement('header');
  el.className = 'topbar';
  el.innerHTML = `
    <div>
      <h1>${title}</h1>
      <p>${subtitle || ''}</p>
    </div>
    <button class="notification" aria-label="Notificações">🔔</button>
  `;
  return el;
}

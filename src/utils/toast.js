let container = null;

function ensureContainer() {
  if (container) return container;
  container = document.createElement('div');
  container.className = 'toast-container';
  document.body.appendChild(container);
  return container;
}

/**
 * type: 'success' | 'error' | 'info' | 'warning'
 */
export function showToast(message, type = 'info', timeout = 4500) {
  const el = ensureContainer();
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.innerHTML = `<span>${message}</span><button aria-label="Fechar notificação">&times;</button>`;
  toast.querySelector('button').onclick = () => toast.remove();
  el.appendChild(toast);
  setTimeout(() => toast.remove(), timeout);
}

export const toast = {
  success: (msg) => showToast(msg, 'success'),
  error: (msg) => showToast(msg, 'error'),
  info: (msg) => showToast(msg, 'info'),
  warning: (msg) => showToast(msg, 'warning'),
};

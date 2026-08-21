import { signOut } from '../auth/authService.js';

const ADMIN_LINKS = [
  { hash: '#/dashboard', icon: '▣', label: 'Dashboard' },
  { hash: '#/reservar', icon: '▤', label: 'Reservar Sala' },
  { hash: '#/reservas', icon: '◫', label: 'Todas as Reservas' },
  { hash: '#/calendario', icon: '▦', label: 'Calendário' },
  { hash: '#/salas', icon: '▧', label: 'Salas' },
  { hash: '#/horarios', icon: '◷', label: 'Horários' },
  { hash: '#/professores', icon: '☺', label: 'Professores' },
  { hash: '#/auditoria', icon: '☰', label: 'Auditoria' },
  { hash: '#/configuracoes', icon: '⚙', label: 'Configurações' },
];

const PROFESSOR_LINKS = [
  { hash: '#/dashboard', icon: '▣', label: 'Dashboard' },
  { hash: '#/reservar', icon: '▤', label: 'Reservar Sala' },
  { hash: '#/reservas', icon: '◫', label: 'Minhas Reservas' },
  { hash: '#/calendario', icon: '▦', label: 'Calendário' },
];

export function renderSidebar(profile) {
  const links = profile.role === 'admin' ? ADMIN_LINKS : PROFESSOR_LINKS;
  const current = window.location.hash || '#/dashboard';
  const initials = (profile.full_name || profile.email || '??')
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const el = document.createElement('aside');
  el.className = 'sidebar';
  el.innerHTML = `
    <div class="logo">
      <div class="logo-icon">R</div>
      <div>
        <h2>ReservaFácil</h2>
        <span>Gestão Escolar</span>
      </div>
    </div>
    <nav>
      ${links
        .map(
          (l) => `<a href="${l.hash}" class="${current.startsWith(l.hash) ? 'active' : ''}"><span>${l.icon}</span> ${l.label}</a>`
        )
        .join('')}
    </nav>
    <div class="sidebar-footer">
      <div class="user">
        <div class="avatar">${initials}</div>
        <div>
          <strong>${profile.full_name || profile.email}</strong>
          <small>${profile.role === 'admin' ? 'Administrador' : 'Professor'}</small>
        </div>
      </div>
      <button class="logout-button" id="logout-btn" aria-label="Sair do sistema">Sair</button>
    </div>
  `;

  el.querySelector('#logout-btn').addEventListener('click', () => signOut());
  return el;
}

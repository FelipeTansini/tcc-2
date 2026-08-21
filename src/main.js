import './styles/style.css';
import { requireAuth, requireAdmin } from './auth/authService.js';
import { renderSidebar } from './components/sidebar.js';
import { renderDashboardAdmin } from './pages/dashboardAdmin.js';
import { renderDashboardProfessor } from './pages/dashboardProfessor.js';
import { renderReserve } from './pages/reserve.js';
import { renderReservationsList } from './pages/myReservations.js';
import { renderCalendar } from './pages/calendar.js';
import { renderAdminRooms } from './pages/adminRooms.js';
import { renderAdminSchedules } from './pages/adminSchedules.js';
import { renderAdminProfessors } from './pages/adminProfessors.js';
import { renderAdminSettings } from './pages/adminSettings.js';
import { renderAdminAudit } from './pages/adminAudit.js';

const app = document.getElementById('app');

const ROUTES = {
  '#/dashboard': { render: (c, p) => (p.role === 'admin' ? renderDashboardAdmin(c, p) : renderDashboardProfessor(c, p)) },
  '#/reservar': { render: (c, p) => renderReserve(c, p) },
  '#/reservas': { render: (c, p) => renderReservationsList(c, p) },
  '#/calendario': { render: (c, p) => renderCalendar(c, p) },
  '#/salas': { render: (c, p) => renderAdminRooms(c, p), adminOnly: true },
  '#/horarios': { render: (c, p) => renderAdminSchedules(c, p), adminOnly: true },
  '#/professores': { render: (c, p) => renderAdminProfessors(c, p), adminOnly: true },
  '#/configuracoes': { render: (c, p) => renderAdminSettings(c, p), adminOnly: true },
  '#/auditoria': { render: (c, p) => renderAdminAudit(c, p), adminOnly: true },
};

async function boot() {
  const profile = await requireAuth();
  if (!profile) return;

  const shell = document.createElement('div');
  shell.appendChild(renderSidebar(profile));
  const main = document.createElement('main');
  main.className = 'main';
  main.id = 'main-content';
  shell.appendChild(main);
  app.innerHTML = '';
  app.appendChild(shell);

  async function renderRoute() {
    const hash = window.location.hash || '#/dashboard';
    const route = ROUTES[hash] || ROUTES['#/dashboard'];
    if (route.adminOnly && !requireAdmin(profile)) return;

    main.innerHTML = '';
    // Reativa o item do menu correspondente
    shell.querySelectorAll('.sidebar nav a').forEach((a) => {
      a.classList.toggle('active', hash.startsWith(a.getAttribute('href')));
    });
    try {
      await route.render(main, profile);
    } catch (err) {
      main.innerHTML = `<p class="empty-state">Erro ao carregar a página: ${err.message}</p>`;
    }
  }

  window.addEventListener('hashchange', renderRoute);
  if (!window.location.hash) window.location.hash = '#/dashboard';
  renderRoute();
}

boot();

import { renderTopbar } from '../components/topbar.js';
import { getProfessorDashboardData } from '../services/dashboard.js';
import { formatDate, statusLabel, statusClass } from '../utils/format.js';
import { toast } from '../utils/toast.js';

export async function renderDashboardProfessor(container, profile) {
  container.appendChild(renderTopbar({ title: `Olá, ${profile.full_name || 'Professor'} 👋`, subtitle: 'Acompanhe suas reservas de salas.' }));

  const loading = document.createElement('p');
  loading.className = 'loading-text';
  loading.textContent = 'Carregando...';
  container.appendChild(loading);

  try {
    const d = await getProfessorDashboardData();
    loading.remove();

    const cards = document.createElement('section');
    cards.className = 'cards';
    cards.innerHTML = `
      <div class="card"><div class="card-icon blue">◷</div><div><span>Reservas hoje</span><strong>${d.todayReservations.length}</strong><small>agendadas para hoje</small></div></div>
      <div class="card"><div class="card-icon green">✓</div><div><span>Salas disponíveis</span><strong>${d.availableRooms}</strong><small>ativas no sistema</small></div></div>
      <div class="card"><div class="card-icon purple">▤</div><div><span>Próximas reservas</span><strong>${d.upcoming.length}</strong><small>confirmadas</small></div></div>
      <div class="card"><div class="card-icon orange">⏳</div><div><span>Expiradas recentes</span><strong>${d.recentExpired.length}</strong><small>últimas registradas</small></div></div>
    `;
    container.appendChild(cards);

    const grid = document.createElement('section');
    grid.className = 'dashboard-grid';
    grid.innerHTML = `
      <div class="reservation-area">
        <div class="section-header"><div><h2>Hoje</h2><p>Suas reservas de hoje.</p></div></div>
        <div class="mini-list">
          ${
            d.todayReservations.length
              ? d.todayReservations
                  .map(
                    (r) => `<div class="mini-item"><div><strong>${r.rooms?.name}</strong><span>${r.time_slots?.start_time?.slice(0,5)}-${r.time_slots?.end_time?.slice(0,5)} · ${r.title}</span></div><span class="badge ${statusClass(r.status)}">${statusLabel(r.status)}</span></div>`
                  )
                  .join('')
              : '<p class="empty-state">Nenhuma reserva para hoje.</p>'
          }
        </div>
      </div>
      <div class="reservation-area">
        <div class="section-header"><div><h2>Próximas reservas</h2><p>A partir de amanhã.</p></div></div>
        <div class="mini-list">
          ${
            d.upcoming.length
              ? d.upcoming
                  .map(
                    (r) => `<div class="mini-item"><div><strong>${r.rooms?.name}</strong><span>${formatDate(r.date)} · ${r.time_slots?.start_time?.slice(0,5)}-${r.time_slots?.end_time?.slice(0,5)}</span></div><span class="badge ${statusClass(r.status)}">${statusLabel(r.status)}</span></div>`
                  )
                  .join('')
              : '<p class="empty-state">Nenhuma reserva futura.</p>'
          }
        </div>
      </div>
    `;
    container.appendChild(grid);
  } catch (err) {
    loading.remove();
    toast.error('Erro ao carregar o dashboard: ' + err.message);
  }
}

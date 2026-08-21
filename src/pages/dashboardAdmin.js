import { renderTopbar } from '../components/topbar.js';
import { getAdminDashboardData } from '../services/dashboard.js';
import { formatDate, statusLabel, statusClass } from '../utils/format.js';
import { toast } from '../utils/toast.js';

export async function renderDashboardAdmin(container, profile) {
  container.appendChild(renderTopbar({ title: `Olá, ${profile.full_name || 'Administrador'} 👋`, subtitle: 'Visão geral do sistema de reservas.' }));

  const loading = document.createElement('p');
  loading.className = 'loading-text';
  loading.textContent = 'Carregando...';
  container.appendChild(loading);

  try {
    const d = await getAdminDashboardData();
    loading.remove();

    const cards = document.createElement('section');
    cards.className = 'cards';
    cards.innerHTML = `
      <div class="card"><div class="card-icon blue">▦</div><div><span>Total de salas</span><strong>${d.rooms.total}</strong><small>${d.rooms.active} ativas · ${d.rooms.inactive} inativas</small></div></div>
      <div class="card"><div class="card-icon green">✓</div><div><span>Reservas ativas</span><strong>${d.reservations.active}</strong><small>confirmadas + em andamento</small></div></div>
      <div class="card"><div class="card-icon orange">◷</div><div><span>Reservas hoje</span><strong>${d.reservations.today}</strong><small>${formatDate(new Date().toISOString().slice(0,10))}</small></div></div>
      <div class="card"><div class="card-icon purple">☺</div><div><span>Professores</span><strong>${d.professors.total}</strong><small>${d.professors.active} ativos</small></div></div>
    `;
    container.appendChild(cards);

    const grid = document.createElement('section');
    grid.className = 'dashboard-grid';
    grid.innerHTML = `
      <div class="reservation-area">
        <div class="section-header"><div><h2>Próximas reservas</h2><p>Reservas confirmadas a partir de hoje.</p></div></div>
        <div class="mini-list">
          ${
            d.upcoming.length
              ? d.upcoming
                  .map(
                    (r) => `<div class="mini-item">
                      <div><strong>${r.rooms?.name || '-'}</strong><span>${formatDate(r.date)} · ${r.time_slots?.start_time?.slice(0,5)}-${r.time_slots?.end_time?.slice(0,5)}</span></div>
                      <span class="badge ${statusClass(r.status)}">${statusLabel(r.status)}</span>
                    </div>`
                  )
                  .join('')
              : '<p class="empty-state">Nenhuma reserva futura encontrada.</p>'
          }
        </div>
      </div>
      <div class="reservation-area">
        <div class="section-header"><div><h2>Atividade recente</h2><p>Últimas reservas registradas no sistema.</p></div></div>
        <div class="mini-list">
          ${
            d.recent.length
              ? d.recent
                  .map(
                    (r) => `<div class="mini-item">
                      <div><strong>${r.rooms?.name || '-'}</strong><span>${r.profiles?.full_name || '-'} · ${formatDate(r.date)}</span></div>
                      <span class="badge ${statusClass(r.status)}">${statusLabel(r.status)}</span>
                    </div>`
                  )
                  .join('')
              : '<p class="empty-state">Nenhuma atividade recente.</p>'
          }
        </div>
      </div>
    `;
    container.appendChild(grid);

    const usage = document.createElement('section');
    usage.className = 'dashboard-grid';
    usage.innerHTML = `
      <div class="reservation-area">
        <div class="section-header"><div><h2>Salas mais utilizadas</h2><p>Últimos 30 dias.</p></div></div>
        <div class="mini-list">
          ${
            d.topRooms.length
              ? d.topRooms.map(([name, n]) => `<div class="mini-item"><div><strong>${name}</strong></div><span>${n} reservas</span></div>`).join('')
              : '<p class="empty-state">Sem dados suficientes ainda.</p>'
          }
        </div>
      </div>
      <div class="reservation-area">
        <div class="section-header"><div><h2>Horários mais utilizados</h2><p>Últimos 30 dias.</p></div></div>
        <div class="mini-list">
          ${
            d.topSlots.length
              ? d.topSlots.map(([name, n]) => `<div class="mini-item"><div><strong>${name}</strong></div><span>${n} reservas</span></div>`).join('')
              : '<p class="empty-state">Sem dados suficientes ainda.</p>'
          }
        </div>
      </div>
    `;
    container.appendChild(usage);
  } catch (err) {
    loading.remove();
    toast.error('Erro ao carregar o dashboard: ' + err.message);
  }
}

import { renderTopbar } from '../components/topbar.js';
import { listReservations, cancelReservation, refreshExpiredReservations } from '../services/reservations.js';
import { formatDate, statusLabel, statusClass } from '../utils/format.js';
import { toast } from '../utils/toast.js';

const FILTERS = [
  { value: 'all', label: 'Todas' },
  { value: 'today', label: 'Hoje' },
  { value: 'upcoming', label: 'Próximas' },
  { value: 'past', label: 'Passadas' },
  { value: 'cancelled', label: 'Canceladas' },
  { value: 'expired', label: 'Expiradas' },
];

export async function renderReservationsList(container, profile) {
  const isAdmin = profile.role === 'admin';
  container.appendChild(
    renderTopbar({
      title: isAdmin ? 'Todas as Reservas' : 'Minhas Reservas',
      subtitle: isAdmin ? 'Visualize e gerencie as reservas de todo o sistema.' : 'Acompanhe suas reservas de salas.',
    })
  );

  await refreshExpiredReservations();

  let state = { filter: 'all', page: 1, search: '' };

  const section = document.createElement('section');
  section.className = 'reservation-area';
  section.innerHTML = `
    <div class="section-header">
      <div><h2>${isAdmin ? 'Reservas do sistema' : 'Suas reservas'}</h2><p>Use os filtros para localizar rapidamente.</p></div>
      <input type="search" id="search-input" placeholder="Pesquisar por título ou finalidade..." class="search-input">
    </div>
    <div class="filter-tabs">
      ${FILTERS.map((f) => `<button data-filter="${f.value}" class="filter-tab ${f.value === 'all' ? 'active' : ''}">${f.label}</button>`).join('')}
    </div>
    <div id="list-body"><p class="loading-text">Carregando...</p></div>
    <div class="pagination" id="pagination"></div>
  `;
  container.appendChild(section);

  const listBody = section.querySelector('#list-body');
  const pagination = section.querySelector('#pagination');

  async function load() {
    listBody.innerHTML = '<p class="loading-text">Carregando...</p>';
    try {
      const { data, count } = await listReservations({
        filter: state.filter,
        scope: isAdmin ? 'all' : 'mine',
        page: state.page,
        search: state.search,
      });

      if (!data.length) {
        listBody.innerHTML = '<p class="empty-state">Nenhuma reserva encontrada.</p>';
        pagination.innerHTML = '';
        return;
      }

      listBody.innerHTML = `
        <table class="data-table">
          <thead><tr>
            <th>Sala</th>${isAdmin ? '<th>Professor</th>' : ''}<th>Data</th><th>Horário</th><th>Título</th><th>Status</th><th></th>
          </tr></thead>
          <tbody>
            ${data
              .map(
                (r) => `<tr>
                  <td>${r.rooms?.name || '-'}</td>
                  ${isAdmin ? `<td>${r.profiles?.full_name || r.profiles?.email || '-'}</td>` : ''}
                  <td>${formatDate(r.date)}</td>
                  <td>${r.time_slots ? r.time_slots.start_time.slice(0,5) + '-' + r.time_slots.end_time.slice(0,5) : '-'}</td>
                  <td>${r.title}</td>
                  <td><span class="badge ${statusClass(r.status)}">${statusLabel(r.status)}</span></td>
                  <td>${['confirmed', 'active'].includes(r.status) ? `<button class="link-btn cancel-btn" data-id="${r.id}">Cancelar</button>` : ''}</td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>
      `;

      const pageSize = 15;
      const totalPages = Math.max(1, Math.ceil((count || 0) / pageSize));
      pagination.innerHTML = `
        <button id="prev-page" ${state.page <= 1 ? 'disabled' : ''}>‹ Anterior</button>
        <span>Página ${state.page} de ${totalPages}</span>
        <button id="next-page" ${state.page >= totalPages ? 'disabled' : ''}>Próxima ›</button>
      `;
      pagination.querySelector('#prev-page')?.addEventListener('click', () => {
        state.page -= 1;
        load();
      });
      pagination.querySelector('#next-page')?.addEventListener('click', () => {
        state.page += 1;
        load();
      });

      listBody.querySelectorAll('.cancel-btn').forEach((btn) =>
        btn.addEventListener('click', async () => {
          if (!confirm('Cancelar esta reserva?')) return;
          btn.textContent = 'Cancelando...';
          try {
            await cancelReservation(btn.dataset.id);
            toast.success('Reserva cancelada.');
            load();
          } catch (err) {
            toast.error(err.message);
          }
        })
      );
    } catch (err) {
      listBody.innerHTML = `<p class="empty-state">Erro ao carregar: ${err.message}</p>`;
    }
  }

  section.querySelectorAll('.filter-tab').forEach((tab) =>
    tab.addEventListener('click', () => {
      section.querySelectorAll('.filter-tab').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      state.filter = tab.dataset.filter;
      state.page = 1;
      load();
    })
  );

  let searchTimeout;
  section.querySelector('#search-input').addEventListener('input', (e) => {
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(() => {
      state.search = e.target.value.trim();
      state.page = 1;
      load();
    }, 350);
  });

  load();
}

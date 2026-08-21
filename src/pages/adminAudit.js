import { renderTopbar } from '../components/topbar.js';
import { listAuditLogs } from '../services/audit.js';
import { formatDateTime } from '../utils/format.js';

export async function renderAdminAudit(container) {
  container.appendChild(renderTopbar({ title: 'Auditoria', subtitle: 'Histórico de ações administrativas e de reservas.' }));

  let state = { page: 1, search: '' };

  const section = document.createElement('section');
  section.className = 'reservation-area';
  section.innerHTML = `
    <div class="section-header">
      <div><h2>Registros</h2><p>Ordenado do mais recente para o mais antigo.</p></div>
      <input type="search" id="audit-search" placeholder="Buscar ação ou entidade..." class="search-input">
    </div>
    <div id="audit-list"><p class="loading-text">Carregando...</p></div>
    <div class="pagination" id="audit-pagination"></div>
  `;
  container.appendChild(section);

  const list = section.querySelector('#audit-list');
  const pagination = section.querySelector('#audit-pagination');

  async function load() {
    list.innerHTML = '<p class="loading-text">Carregando...</p>';
    try {
      const { data, count } = await listAuditLogs({ page: state.page, search: state.search });
      if (!data.length) {
        list.innerHTML = '<p class="empty-state">Nenhum registro de auditoria ainda.</p>';
        pagination.innerHTML = '';
        return;
      }
      list.innerHTML = `
        <table class="data-table">
          <thead><tr><th>Data/hora</th><th>Ação</th><th>Entidade</th><th>Descrição</th><th>Responsável</th></tr></thead>
          <tbody>
            ${data
              .map(
                (a) => `<tr>
                  <td>${formatDateTime(a.created_at)}</td>
                  <td>${a.action}</td>
                  <td>${a.entity}</td>
                  <td>${a.description || '-'}</td>
                  <td>${a.profiles?.full_name || a.profiles?.email || 'Sistema'}</td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>
      `;
      const pageSize = 20;
      const totalPages = Math.max(1, Math.ceil((count || 0) / pageSize));
      pagination.innerHTML = `
        <button id="prev" ${state.page <= 1 ? 'disabled' : ''}>‹ Anterior</button>
        <span>Página ${state.page} de ${totalPages}</span>
        <button id="next" ${state.page >= totalPages ? 'disabled' : ''}>Próxima ›</button>`;
      pagination.querySelector('#prev')?.addEventListener('click', () => { state.page--; load(); });
      pagination.querySelector('#next')?.addEventListener('click', () => { state.page++; load(); });
    } catch (err) {
      list.innerHTML = `<p class="empty-state">Erro: ${err.message}</p>`;
    }
  }

  let t;
  section.querySelector('#audit-search').addEventListener('input', (e) => {
    clearTimeout(t);
    t = setTimeout(() => { state.search = e.target.value.trim(); state.page = 1; load(); }, 350);
  });

  load();
}

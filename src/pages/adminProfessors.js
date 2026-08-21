import { renderTopbar } from '../components/topbar.js';
import { listProfessors, createProfessor, setProfessorActive, deleteProfessor } from '../services/professors.js';
import { getAllSettings } from '../services/settings.js';
import { openModal } from '../components/modal.js';
import { toast } from '../utils/toast.js';

export async function renderAdminProfessors(container) {
  const settings = await getAllSettings();
  container.appendChild(
    renderTopbar({
      title: 'Professores',
      subtitle: `Pré-cadastre professores pelo e-mail institucional${settings.institution_domain ? ' (@' + settings.institution_domain + ')' : ''}.`,
    })
  );

  let state = { page: 1, search: '' };

  const section = document.createElement('section');
  section.className = 'reservation-area';
  section.innerHTML = `
    <div class="section-header">
      <div><h2>Professores cadastrados</h2><p>Somente professores cadastrados e ativos podem acessar o sistema.</p></div>
      <div class="header-actions">
        <input type="search" id="prof-search" placeholder="Buscar por nome ou e-mail..." class="search-input">
        <button class="view-button primary" id="new-prof-btn">+ Novo professor</button>
      </div>
    </div>
    <div id="prof-list"><p class="loading-text">Carregando...</p></div>
    <div class="pagination" id="prof-pagination"></div>
  `;
  container.appendChild(section);

  const list = section.querySelector('#prof-list');
  const pagination = section.querySelector('#prof-pagination');

  async function load() {
    list.innerHTML = '<p class="loading-text">Carregando...</p>';
    try {
      const { data, count } = await listProfessors({ search: state.search, page: state.page });
      if (!data.length) {
        list.innerHTML = '<p class="empty-state">Nenhum professor cadastrado.</p>';
        pagination.innerHTML = '';
        return;
      }
      list.innerHTML = `
        <table class="data-table">
          <thead><tr><th>Nome</th><th>E-mail</th><th>Status</th><th>Vínculo</th><th></th></tr></thead>
          <tbody>
            ${data
              .map(
                (p) => `<tr>
                  <td>${p.full_name}</td>
                  <td>${p.email}</td>
                  <td><span class="badge ${p.active ? 'badge-green' : 'badge-gray'}">${p.active ? 'Ativo' : 'Inativo'}</span></td>
                  <td>${p.profile_id ? 'Já fez login' : 'Aguardando 1º login'}</td>
                  <td>
                    <button class="link-btn toggle-prof" data-id="${p.id}" data-active="${p.active}">${p.active ? 'Desativar' : 'Ativar'}</button>
                    <button class="link-btn danger delete-prof" data-id="${p.id}">Excluir</button>
                  </td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>
      `;

      const pageSize = 15;
      const totalPages = Math.max(1, Math.ceil((count || 0) / pageSize));
      pagination.innerHTML = `
        <button id="prev" ${state.page <= 1 ? 'disabled' : ''}>‹ Anterior</button>
        <span>Página ${state.page} de ${totalPages}</span>
        <button id="next" ${state.page >= totalPages ? 'disabled' : ''}>Próxima ›</button>`;
      pagination.querySelector('#prev')?.addEventListener('click', () => { state.page--; load(); });
      pagination.querySelector('#next')?.addEventListener('click', () => { state.page++; load(); });

      list.querySelectorAll('.toggle-prof').forEach((btn) =>
        btn.addEventListener('click', async () => {
          try {
            await setProfessorActive(btn.dataset.id, btn.dataset.active !== 'true');
            toast.success('Status atualizado.');
            load();
          } catch (err) {
            toast.error(err.message);
          }
        })
      );
      list.querySelectorAll('.delete-prof').forEach((btn) =>
        btn.addEventListener('click', async () => {
          if (!confirm('Excluir este professor? Só é possível se não houver reservas vinculadas.')) return;
          try {
            await deleteProfessor(btn.dataset.id);
            toast.success('Professor excluído.');
            load();
          } catch {
            toast.error('Não foi possível excluir: pode haver reservas vinculadas. Considere desativar.');
          }
        })
      );
    } catch (err) {
      list.innerHTML = `<p class="empty-state">Erro: ${err.message}</p>`;
    }
  }

  function openForm() {
    openModal({
      title: 'Novo professor',
      bodyHtml: `
        <form id="prof-form" class="reservation-form">
          <div class="form-group full"><label for="f-name">Nome completo</label><input id="f-name" required></div>
          <div class="form-group full"><label for="f-email">E-mail institucional</label><input id="f-email" type="email" required placeholder="professor@instituicao.edu.br"></div>
          <button type="submit" class="reserve-button">Cadastrar professor</button>
        </form>
      `,
      onMount: (body, close) => {
        body.querySelector('#prof-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            await createProfessor({
              full_name: body.querySelector('#f-name').value.trim(),
              email: body.querySelector('#f-email').value.trim(),
            });
            toast.success('Professor cadastrado. Ele terá acesso liberado no primeiro login com esse e-mail.');
            close();
            load();
          } catch (err) {
            toast.error(err.message.includes('duplicate') ? 'Já existe um professor com esse e-mail.' : err.message);
          }
        });
      },
    });
  }

  section.querySelector('#new-prof-btn').addEventListener('click', openForm);
  let t;
  section.querySelector('#prof-search').addEventListener('input', (e) => {
    clearTimeout(t);
    t = setTimeout(() => { state.search = e.target.value.trim(); state.page = 1; load(); }, 350);
  });

  load();
}

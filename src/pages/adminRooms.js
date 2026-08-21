import { renderTopbar } from '../components/topbar.js';
import { listRooms, createRoom, updateRoom, setRoomActive, deleteRoom } from '../services/rooms.js';
import { openModal } from '../components/modal.js';
import { toast } from '../utils/toast.js';

const ROOM_TYPES = ['Sala de aula', 'Laboratório', 'Auditório', 'Sala de reunião', 'Outro'];

export async function renderAdminRooms(container) {
  container.appendChild(renderTopbar({ title: 'Salas', subtitle: 'Cadastre e gerencie as salas da instituição.' }));

  let state = { page: 1, search: '' };

  const section = document.createElement('section');
  section.className = 'rooms-section';
  section.innerHTML = `
    <div class="section-header">
      <div><h2>Salas cadastradas</h2><p>Gerencie disponibilidade, capacidade e dados de cada sala.</p></div>
      <div class="header-actions">
        <input type="search" id="room-search" placeholder="Buscar sala..." class="search-input">
        <button class="view-button primary" id="new-room-btn">+ Nova sala</button>
      </div>
    </div>
    <div class="rooms-grid" id="rooms-grid"><p class="loading-text">Carregando...</p></div>
    <div class="pagination" id="rooms-pagination"></div>
  `;
  container.appendChild(section);

  const grid = section.querySelector('#rooms-grid');
  const pagination = section.querySelector('#rooms-pagination');

  async function load() {
    grid.innerHTML = '<p class="loading-text">Carregando...</p>';
    try {
      const { data, count } = await listRooms({ search: state.search, page: state.page, pageSize: 12 });
      if (!data.length) {
        grid.innerHTML = '<p class="empty-state">Nenhuma sala cadastrada.</p>';
        pagination.innerHTML = '';
        return;
      }
      grid.innerHTML = data
        .map(
          (r) => `
        <div class="room ${r.active ? 'available' : 'reserved'}">
          <div class="room-top">
            <span class="room-number">${r.code || '-'}</span>
            <span class="status">${r.active ? 'Ativa' : 'Inativa'}</span>
          </div>
          <h3>${r.name}</h3>
          <p>📍 ${r.building || 'Sem bloco'} • ${r.capacity || '?'} lugares</p>
          <p class="room-type">${r.type || ''}</p>
          <div class="room-actions">
            <button class="link-btn edit-room" data-id="${r.id}">Editar</button>
            <button class="link-btn toggle-room" data-id="${r.id}" data-active="${r.active}">${r.active ? 'Desativar' : 'Ativar'}</button>
            <button class="link-btn danger delete-room" data-id="${r.id}">Excluir</button>
          </div>
        </div>`
        )
        .join('');

      const pageSize = 12;
      const totalPages = Math.max(1, Math.ceil((count || 0) / pageSize));
      pagination.innerHTML = `
        <button id="prev" ${state.page <= 1 ? 'disabled' : ''}>‹ Anterior</button>
        <span>Página ${state.page} de ${totalPages}</span>
        <button id="next" ${state.page >= totalPages ? 'disabled' : ''}>Próxima ›</button>`;
      pagination.querySelector('#prev')?.addEventListener('click', () => { state.page--; load(); });
      pagination.querySelector('#next')?.addEventListener('click', () => { state.page++; load(); });

      grid.querySelectorAll('.edit-room').forEach((btn) => btn.addEventListener('click', () => openRoomForm(data.find((r) => r.id === btn.dataset.id))));
      grid.querySelectorAll('.toggle-room').forEach((btn) =>
        btn.addEventListener('click', async () => {
          try {
            await setRoomActive(btn.dataset.id, btn.dataset.active !== 'true');
            toast.success('Status da sala atualizado.');
            load();
          } catch (err) {
            toast.error(err.message);
          }
        })
      );
      grid.querySelectorAll('.delete-room').forEach((btn) =>
        btn.addEventListener('click', async () => {
          if (!confirm('Excluir esta sala? Isso só é possível se não houver reservas vinculadas.')) return;
          try {
            await deleteRoom(btn.dataset.id);
            toast.success('Sala excluída.');
            load();
          } catch (err) {
            toast.error('Não foi possível excluir: pode haver reservas vinculadas a esta sala. Considere desativá-la.');
          }
        })
      );
    } catch (err) {
      grid.innerHTML = `<p class="empty-state">Erro: ${err.message}</p>`;
    }
  }

  function openRoomForm(room) {
    const isEdit = !!room;
    openModal({
      title: isEdit ? 'Editar sala' : 'Nova sala',
      bodyHtml: `
        <form id="room-form" class="reservation-form">
          <div class="form-group"><label for="f-name">Nome</label><input id="f-name" required value="${room?.name || ''}"></div>
          <div class="form-group"><label for="f-code">Código</label><input id="f-code" value="${room?.code || ''}"></div>
          <div class="form-group"><label for="f-building">Bloco</label><input id="f-building" value="${room?.building || ''}"></div>
          <div class="form-group"><label for="f-floor">Andar</label><input id="f-floor" value="${room?.floor || ''}"></div>
          <div class="form-group"><label for="f-capacity">Capacidade</label><input id="f-capacity" type="number" min="1" value="${room?.capacity || ''}"></div>
          <div class="form-group"><label for="f-type">Tipo</label>
            <select id="f-type">${ROOM_TYPES.map((t) => `<option ${room?.type === t ? 'selected' : ''}>${t}</option>`).join('')}</select>
          </div>
          <div class="form-group full"><label for="f-location">Localização</label><input id="f-location" value="${room?.location || ''}"></div>
          <div class="form-group full"><label for="f-equipment">Equipamentos</label><input id="f-equipment" value="${room?.equipment || ''}"></div>
          <div class="form-group full"><label for="f-description">Descrição</label><textarea id="f-description">${room?.description || ''}</textarea></div>
          <button type="submit" class="reserve-button">${isEdit ? 'Salvar alterações' : 'Criar sala'}</button>
        </form>
      `,
      onMount: (body, close) => {
        body.querySelector('#room-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const payload = {
            name: body.querySelector('#f-name').value.trim(),
            code: body.querySelector('#f-code').value.trim() || null,
            building: body.querySelector('#f-building').value.trim() || null,
            floor: body.querySelector('#f-floor').value.trim() || null,
            capacity: Number(body.querySelector('#f-capacity').value) || null,
            type: body.querySelector('#f-type').value,
            location: body.querySelector('#f-location').value.trim() || null,
            equipment: body.querySelector('#f-equipment').value.trim() || null,
            description: body.querySelector('#f-description').value.trim() || null,
          };
          try {
            if (isEdit) await updateRoom(room.id, payload);
            else await createRoom(payload);
            toast.success(isEdit ? 'Sala atualizada.' : 'Sala criada.');
            close();
            load();
          } catch (err) {
            toast.error(err.message);
          }
        });
      },
    });
  }

  section.querySelector('#new-room-btn').addEventListener('click', () => openRoomForm(null));
  let t;
  section.querySelector('#room-search').addEventListener('input', (e) => {
    clearTimeout(t);
    t = setTimeout(() => { state.search = e.target.value.trim(); state.page = 1; load(); }, 350);
  });

  load();
}

import { renderTopbar } from '../components/topbar.js';
import {
  listTimeSlots,
  createTimeSlot,
  updateTimeSlot,
  setTimeSlotActive,
  deleteTimeSlot,
  reorderTimeSlots,
  WINDOW_MIN,
  WINDOW_MAX,
} from '../services/timeSlots.js';
import { openModal } from '../components/modal.js';
import { toast } from '../utils/toast.js';

export async function renderAdminSchedules(container) {
  container.appendChild(
    renderTopbar({ title: 'Horários', subtitle: `Configure os intervalos de horário permitidos (entre ${WINDOW_MIN} e ${WINDOW_MAX}).` })
  );

  const section = document.createElement('section');
  section.className = 'reservation-area';
  section.innerHTML = `
    <div class="section-header">
      <div><h2>Horários configurados</h2><p>Arraste para reordenar. A janela permitida é ${WINDOW_MIN} - ${WINDOW_MAX}.</p></div>
      <button class="view-button primary" id="new-slot-btn">+ Novo horário</button>
    </div>
    <div id="slots-list"><p class="loading-text">Carregando...</p></div>
  `;
  container.appendChild(section);

  const list = section.querySelector('#slots-list');

  async function load() {
    list.innerHTML = '<p class="loading-text">Carregando...</p>';
    try {
      const slots = await listTimeSlots();
      if (!slots.length) {
        list.innerHTML = '<p class="empty-state">Nenhum horário configurado.</p>';
        return;
      }
      list.innerHTML = `
        <table class="data-table">
          <thead><tr><th>Nome</th><th>Início</th><th>Fim</th><th>Status</th><th></th></tr></thead>
          <tbody>
            ${slots
              .map(
                (s) => `<tr draggable="true" data-id="${s.id}">
                  <td>☰ ${s.name || '-'}</td>
                  <td>${s.start_time.slice(0,5)}</td>
                  <td>${s.end_time.slice(0,5)}</td>
                  <td><span class="badge ${s.active ? 'badge-green' : 'badge-gray'}">${s.active ? 'Ativo' : 'Inativo'}</span></td>
                  <td>
                    <button class="link-btn edit-slot" data-id="${s.id}">Editar</button>
                    <button class="link-btn toggle-slot" data-id="${s.id}" data-active="${s.active}">${s.active ? 'Desativar' : 'Ativar'}</button>
                    <button class="link-btn danger delete-slot" data-id="${s.id}">Excluir</button>
                  </td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>
      `;

      enableDragReorder(list.querySelector('tbody'));

      list.querySelectorAll('.edit-slot').forEach((btn) => btn.addEventListener('click', () => openForm(slots.find((s) => s.id === btn.dataset.id))));
      list.querySelectorAll('.toggle-slot').forEach((btn) =>
        btn.addEventListener('click', async () => {
          try {
            await setTimeSlotActive(btn.dataset.id, btn.dataset.active !== 'true');
            toast.success('Status atualizado.');
            load();
          } catch (err) {
            toast.error(err.message);
          }
        })
      );
      list.querySelectorAll('.delete-slot').forEach((btn) =>
        btn.addEventListener('click', async () => {
          if (!confirm('Excluir este horário? Só é possível se não houver reservas vinculadas.')) return;
          try {
            await deleteTimeSlot(btn.dataset.id);
            toast.success('Horário excluído.');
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

  function enableDragReorder(tbody) {
    let dragged;
    tbody.querySelectorAll('tr').forEach((row) => {
      row.addEventListener('dragstart', () => { dragged = row; });
      row.addEventListener('dragover', (e) => e.preventDefault());
      row.addEventListener('drop', async () => {
        if (dragged && dragged !== row) {
          row.parentNode.insertBefore(dragged, row.nextSibling);
          const ids = [...tbody.querySelectorAll('tr')].map((r) => r.dataset.id);
          try {
            await reorderTimeSlots(ids);
            toast.success('Ordem atualizada.');
          } catch (err) {
            toast.error(err.message);
          }
        }
      });
    });
  }

  function openForm(slot) {
    const isEdit = !!slot;
    openModal({
      title: isEdit ? 'Editar horário' : 'Novo horário',
      bodyHtml: `
        <form id="slot-form" class="reservation-form">
          <div class="form-group full"><label for="f-name">Nome (opcional)</label><input id="f-name" placeholder="Ex: 1º horário" value="${slot?.name || ''}"></div>
          <div class="form-group"><label for="f-start">Início</label><input id="f-start" type="time" min="${WINDOW_MIN}" max="${WINDOW_MAX}" required value="${slot?.start_time?.slice(0,5) || ''}"></div>
          <div class="form-group"><label for="f-end">Fim</label><input id="f-end" type="time" min="${WINDOW_MIN}" max="${WINDOW_MAX}" required value="${slot?.end_time?.slice(0,5) || ''}"></div>
          <button type="submit" class="reserve-button">${isEdit ? 'Salvar alterações' : 'Criar horário'}</button>
        </form>
      `,
      onMount: (body, close) => {
        body.querySelector('#slot-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const payload = {
            name: body.querySelector('#f-name').value.trim() || null,
            start_time: body.querySelector('#f-start').value,
            end_time: body.querySelector('#f-end').value,
          };
          try {
            if (isEdit) await updateTimeSlot(slot.id, payload);
            else await createTimeSlot({ ...payload, order_index: 999 });
            toast.success(isEdit ? 'Horário atualizado.' : 'Horário criado.');
            close();
            load();
          } catch (err) {
            toast.error(err.message);
          }
        });
      },
    });
  }

  section.querySelector('#new-slot-btn').addEventListener('click', () => openForm(null));
  load();
}

import { renderTopbar } from '../components/topbar.js';
import { listRooms } from '../services/rooms.js';
import { listTimeSlots } from '../services/timeSlots.js';
import { createReservation, checkAvailability, refreshExpiredReservations } from '../services/reservations.js';
import { toast } from '../utils/toast.js';
import { todayInSaoPaulo } from '../utils/format.js';
import { supabase } from '../lib/supabaseClient.js';

export async function renderReserve(container) {
  container.appendChild(renderTopbar({ title: 'Nova reserva', subtitle: 'Preencha os dados para reservar uma sala.' }));

  await refreshExpiredReservations();

  const [{ data: rooms }, slots] = await Promise.all([
    listRooms({ onlyActive: true, pageSize: 100 }),
    listTimeSlots({ onlyActive: true }),
  ]);

  const section = document.createElement('section');
  section.className = 'reservation-area';
  section.innerHTML = `
    <div class="section-header">
      <div><h2>Nova reserva</h2><p>Preencha os dados para reservar uma sala.</p></div>
    </div>
    <form class="reservation-form" id="reservation-form">
      <div class="form-group">
        <label for="room">Selecionar sala</label>
        <select id="room" required>
          <option value="">Selecione uma sala</option>
          ${rooms.map((r) => `<option value="${r.id}">${r.name}${r.code ? ' (' + r.code + ')' : ''} · ${r.capacity || '?'} lugares</option>`).join('')}
        </select>
      </div>
      <div class="form-group">
        <label for="date">Data</label>
        <input type="date" id="date" min="${todayInSaoPaulo()}" required>
      </div>
      <div class="form-group">
        <label for="slot">Horário</label>
        <select id="slot" required>
          <option value="">Selecione o horário</option>
          ${slots.map((s) => `<option value="${s.id}">${s.name || ''} ${s.start_time.slice(0,5)} - ${s.end_time.slice(0,5)}</option>`).join('')}
        </select>
        <small id="availability-msg" class="field-hint"></small>
      </div>
      <div class="form-group">
        <label for="title">Título</label>
        <input type="text" id="title" placeholder="Ex: Reunião de pais, Aula de reforço..." required maxlength="120">
      </div>
      <div class="form-group full">
        <label for="purpose">Finalidade da reserva</label>
        <textarea id="purpose" placeholder="Informe o motivo da reserva..." required maxlength="500"></textarea>
      </div>
      <button type="submit" class="reserve-button" id="submit-btn">+ Confirmar reserva</button>
    </form>
  `;
  container.appendChild(section);

  if (!rooms.length) {
    section.querySelector('.reservation-form').insertAdjacentHTML('afterbegin', '<p class="empty-state full">Nenhuma sala disponível no momento.</p>');
  }
  if (!slots.length) {
    section.querySelector('.reservation-form').insertAdjacentHTML('afterbegin', '<p class="empty-state full">Nenhum horário configurado pelo administrador ainda.</p>');
  }

  const form = section.querySelector('#reservation-form');
  const roomSel = section.querySelector('#room');
  const dateInput = section.querySelector('#date');
  const slotSel = section.querySelector('#slot');
  const availMsg = section.querySelector('#availability-msg');

  async function checkAvail() {
    if (roomSel.value && dateInput.value && slotSel.value) {
      availMsg.textContent = 'Verificando disponibilidade...';
      const ok = await checkAvailability(roomSel.value, dateInput.value, slotSel.value);
      availMsg.textContent = ok ? '✓ Horário disponível.' : '✗ Já existe uma reserva para esta sala neste horário.';
      availMsg.className = 'field-hint ' + (ok ? 'ok' : 'error');
    } else {
      availMsg.textContent = '';
    }
  }
  [roomSel, dateInput, slotSel].forEach((el) => el.addEventListener('change', checkAvail));

  // Realtime: se outra pessoa reservar enquanto o professor está vendo esta tela,
  // reavaliamos a disponibilidade automaticamente.
  const channel = supabase
    .channel('reservations-watch')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'reservations' }, () => checkAvail())
    .subscribe();
  window.addEventListener('hashchange', () => supabase.removeChannel(channel), { once: true });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = section.querySelector('#submit-btn');
    btn.disabled = true;
    btn.textContent = 'Salvando...';
    try {
      await createReservation({
        room_id: roomSel.value,
        date: dateInput.value,
        time_slot_id: slotSel.value,
        title: section.querySelector('#title').value.trim(),
        purpose: section.querySelector('#purpose').value.trim(),
      });
      toast.success('Reserva criada com sucesso.');
      form.reset();
      availMsg.textContent = '';
    } catch (err) {
      toast.error(err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = '+ Confirmar reserva';
    }
  });
}

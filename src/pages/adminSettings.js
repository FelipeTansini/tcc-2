import { renderTopbar } from '../components/topbar.js';
import { getAllSettings, updateSettings } from '../services/settings.js';
import { toast } from '../utils/toast.js';

export async function renderAdminSettings(container) {
  container.appendChild(renderTopbar({ title: 'Configurações', subtitle: 'Ajuste o funcionamento do sistema.' }));

  const s = await getAllSettings();

  const section = document.createElement('section');
  section.className = 'reservation-area';
  section.innerHTML = `
    <form id="settings-form">
      <div class="settings-section">
        <h3>Sistema</h3>
        <div class="reservation-form">
          <div class="form-group"><label for="system_name">Nome do sistema</label><input id="system_name" value="${s.system_name || ''}"></div>
          <div class="form-group"><label for="timezone">Timezone</label><input id="timezone" value="${s.timezone}" readonly></div>
        </div>
      </div>

      <div class="settings-section">
        <h3>Instituição</h3>
        <div class="reservation-form">
          <div class="form-group"><label for="institution_name">Nome da instituição</label><input id="institution_name" value="${s.institution_name || ''}"></div>
          <div class="form-group"><label for="institution_domain">Domínio institucional (professores)</label><input id="institution_domain" placeholder="instituicao.edu.br" value="${s.institution_domain || ''}"></div>
        </div>
      </div>

      <div class="settings-section">
        <h3>Reservas</h3>
        <div class="reservation-form">
          <div class="form-group"><label for="min_booking_notice_minutes">Antecedência mínima (minutos)</label><input id="min_booking_notice_minutes" type="number" min="0" value="${s.min_booking_notice_minutes}"></div>
          <div class="form-group"><label for="min_cancel_notice_minutes">Antecedência mínima p/ cancelar (minutos)</label><input id="min_cancel_notice_minutes" type="number" min="0" value="${s.min_cancel_notice_minutes}"></div>
          <div class="form-group"><label for="max_future_reservations_per_professor">Máx. de reservas futuras por professor</label><input id="max_future_reservations_per_professor" type="number" min="1" value="${s.max_future_reservations_per_professor}"></div>
          <div class="form-group">
            <label for="allow_same_day_booking">Permitir reserva no mesmo dia</label>
            <select id="allow_same_day_booking">
              <option value="true" ${s.allow_same_day_booking ? 'selected' : ''}>Sim</option>
              <option value="false" ${!s.allow_same_day_booking ? 'selected' : ''}>Não</option>
            </select>
          </div>
        </div>
      </div>

      <div class="settings-section">
        <h3>Horários</h3>
        <div class="reservation-form">
          <div class="form-group"><label for="time_window_start">Horário mínimo permitido</label><input id="time_window_start" type="time" value="${s.time_window_start}" readonly></div>
          <div class="form-group"><label for="time_window_end">Horário máximo permitido</label><input id="time_window_end" type="time" value="${s.time_window_end}" readonly></div>
        </div>
        <p class="field-hint">Esses limites são aplicados diretamente no banco de dados (constraint) e não podem ser contornados pelo frontend.</p>
      </div>

      <button type="submit" class="reserve-button">Salvar configurações</button>
    </form>
  `;
  container.appendChild(section);

  section.querySelector('#settings-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type=submit]');
    btn.disabled = true;
    btn.textContent = 'Salvando...';
    try {
      await updateSettings({
        system_name: section.querySelector('#system_name').value.trim(),
        institution_name: section.querySelector('#institution_name').value.trim(),
        institution_domain: section.querySelector('#institution_domain').value.trim().toLowerCase(),
        min_booking_notice_minutes: Number(section.querySelector('#min_booking_notice_minutes').value),
        min_cancel_notice_minutes: Number(section.querySelector('#min_cancel_notice_minutes').value),
        max_future_reservations_per_professor: Number(section.querySelector('#max_future_reservations_per_professor').value),
        allow_same_day_booking: section.querySelector('#allow_same_day_booking').value === 'true',
      });
      toast.success('Configurações salvas.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Salvar configurações';
    }
  });
}

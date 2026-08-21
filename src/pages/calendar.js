import { renderTopbar } from '../components/topbar.js';
import { listReservationsForRange, refreshExpiredReservations } from '../services/reservations.js';
import { statusLabel, statusClass } from '../utils/format.js';

export async function renderCalendar(container) {
  container.appendChild(renderTopbar({ title: 'Calendário', subtitle: 'Visualize todas as reservas por mês.' }));
  await refreshExpiredReservations();

  let cursor = new Date();

  const section = document.createElement('section');
  section.className = 'reservation-area';
  section.innerHTML = `
    <div class="section-header">
      <div><h2 id="cal-title"></h2><p>Clique em um dia para ver os detalhes.</p></div>
      <div class="cal-nav">
        <button id="cal-prev">‹</button>
        <button id="cal-today">Hoje</button>
        <button id="cal-next">›</button>
      </div>
    </div>
    <div class="calendar-grid" id="cal-grid"></div>
    <div id="cal-day-details"></div>
  `;
  container.appendChild(section);

  const grid = section.querySelector('#cal-grid');
  const title = section.querySelector('#cal-title');
  const details = section.querySelector('#cal-day-details');

  async function draw() {
    title.textContent = cursor.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'America/Sao_Paulo' });
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const startStr = firstDay.toISOString().slice(0, 10);
    const endStr = lastDay.toISOString().slice(0, 10);

    grid.innerHTML = '<p class="loading-text">Carregando...</p>';
    const reservations = await listReservationsForRange(startStr, endStr);
    const byDay = {};
    for (const r of reservations) {
      (byDay[r.date] ||= []).push(r);
    }

    const weekdayLabels = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    let html = weekdayLabels.map((w) => `<div class="cal-weekday">${w}</div>`).join('');
    const startOffset = firstDay.getDay();
    for (let i = 0; i < startOffset; i++) html += '<div class="cal-cell empty"></div>';

    for (let day = 1; day <= lastDay.getDate(); day++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const dayReservations = byDay[dateStr] || [];
      html += `<div class="cal-cell" data-date="${dateStr}">
        <span class="cal-day-number">${day}</span>
        ${dayReservations.slice(0, 2).map((r) => `<span class="cal-chip ${statusClass(r.status)}">${r.rooms?.name || ''}</span>`).join('')}
        ${dayReservations.length > 2 ? `<span class="cal-more">+${dayReservations.length - 2}</span>` : ''}
      </div>`;
    }

    grid.innerHTML = html;

    grid.querySelectorAll('.cal-cell:not(.empty)').forEach((cell) =>
      cell.addEventListener('click', () => {
        const date = cell.dataset.date;
        const items = byDay[date] || [];
        details.innerHTML = `
          <div class="section-header"><div><h2>${new Date(date + 'T00:00:00').toLocaleDateString('pt-BR')}</h2></div></div>
          ${
            items.length
              ? `<div class="mini-list">${items
                  .map(
                    (r) => `<div class="mini-item"><div><strong>${r.rooms?.name}</strong><span>${r.time_slots?.start_time?.slice(0,5)}-${r.time_slots?.end_time?.slice(0,5)} · ${r.profiles?.full_name || ''}</span></div><span class="badge ${statusClass(r.status)}">${statusLabel(r.status)}</span></div>`
                  )
                  .join('')}</div>`
              : '<p class="empty-state">Nenhuma reserva neste dia.</p>'
          }
        `;
      })
    );
  }

  section.querySelector('#cal-prev').addEventListener('click', () => {
    cursor = new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1);
    draw();
  });
  section.querySelector('#cal-next').addEventListener('click', () => {
    cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
    draw();
  });
  section.querySelector('#cal-today').addEventListener('click', () => {
    cursor = new Date();
    draw();
  });

  draw();
}

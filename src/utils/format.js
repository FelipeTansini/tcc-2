export const TIMEZONE = 'America/Sao_Paulo';

export function formatDate(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(`${dateStr}T00:00:00`);
  return new Intl.DateTimeFormat('pt-BR', { timeZone: TIMEZONE }).format(d);
}

export function formatDateTime(isoStr) {
  if (!isoStr) return '-';
  const d = new Date(isoStr);
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: TIMEZONE,
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(d);
}

export function todayInSaoPaulo() {
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE }); // en-CA => YYYY-MM-DD
  return fmt.format(new Date());
}

export function statusLabel(status) {
  const map = {
    confirmed: 'Confirmada',
    active: 'Em andamento',
    expired: 'Expirada',
    cancelled: 'Cancelada',
    completed: 'Concluída',
  };
  return map[status] || status;
}

export function statusClass(status) {
  const map = {
    confirmed: 'badge-blue',
    active: 'badge-green',
    expired: 'badge-gray',
    cancelled: 'badge-orange',
    completed: 'badge-purple',
  };
  return map[status] || 'badge-gray';
}

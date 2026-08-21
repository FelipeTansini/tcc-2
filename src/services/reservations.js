import { supabase } from '../lib/supabaseClient.js';

/**
 * Cria uma reserva. O responsável (user_id) é sempre o usuário autenticado —
 * o valor é preenchido no banco pela policy/trigger, nunca escolhido no frontend.
 * O conflito de horário (mesma sala + data + horário) é impedido por um índice
 * único parcial no PostgreSQL (ver schema.sql), então mesmo requisições
 * simultâneas não conseguem duplicar uma reserva.
 */
export async function createReservation({ room_id, date, time_slot_id, title, purpose }) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Sessão expirada. Faça login novamente.');

  const { data, error } = await supabase
    .from('reservations')
    .insert({ room_id, date, time_slot_id, title, purpose, user_id: user.id })
    .select('*, rooms(name, code), time_slots(name, start_time, end_time)')
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new Error('Essa sala já está reservada nesse horário e data. Escolha outro horário.');
    }
    throw error;
  }
  return data;
}

export async function cancelReservation(id) {
  const { data, error } = await supabase
    .from('reservations')
    .update({ status: 'cancelled', cancelled_at: new Date().toISOString() })
    .eq('id', id)
    .in('status', ['confirmed', 'active'])
    .select()
    .single();
  if (error) throw error;
  return data;
}

/**
 * filter: 'today' | 'upcoming' | 'past' | 'cancelled' | 'expired' | 'all'
 * scope: 'mine' | 'all' (admin)
 */
export async function listReservations({ filter = 'all', scope = 'mine', page = 1, pageSize = 15, search = '' } = {}) {
  let query = supabase
    .from('reservations')
    .select(
      '*, rooms(name, code, building), time_slots(name, start_time, end_time), profiles:user_id(full_name, email)',
      { count: 'exact' }
    )
    .order('date', { ascending: false })
    .order('created_at', { ascending: false });

  if (scope === 'mine') {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    query = query.eq('user_id', user.id);
  }

  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

  if (filter === 'today') query = query.eq('date', today);
  else if (filter === 'upcoming') query = query.gte('date', today).in('status', ['confirmed', 'active']);
  else if (filter === 'past') query = query.lt('date', today);
  else if (filter === 'cancelled') query = query.eq('status', 'cancelled');
  else if (filter === 'expired') query = query.eq('status', 'expired');

  if (search) {
    query = query.or(`title.ilike.%${search}%,purpose.ilike.%${search}%`);
  }

  const from = (page - 1) * pageSize;
  query = query.range(from, from + pageSize - 1);

  const { data, error, count } = await query;
  if (error) throw error;
  return { data, count };
}

export async function checkAvailability(room_id, date, time_slot_id) {
  const { data, error } = await supabase
    .from('reservations')
    .select('id')
    .eq('room_id', room_id)
    .eq('date', date)
    .eq('time_slot_id', time_slot_id)
    .in('status', ['confirmed', 'active'])
    .maybeSingle();
  if (error) throw error;
  return !data; // true = disponível
}

/**
 * Chama a função PostgreSQL que expira reservas vencidas.
 * Em produção isso roda sozinho via pg_cron (a cada 5 min, ver schema.sql).
 * Chamamos aqui também ao carregar telas críticas para refletir o estado
 * mais atual possível na UI, sem depender só do agendamento do banco.
 */
export async function refreshExpiredReservations() {
  const { error } = await supabase.rpc('expire_reservations');
  if (error) console.warn('Não foi possível atualizar reservas expiradas agora:', error.message);
}

export async function listReservationsForRange(startDate, endDate) {
  const { data, error } = await supabase
    .from('reservations')
    .select('*, rooms(name), time_slots(name, start_time, end_time), profiles:user_id(full_name)')
    .gte('date', startDate)
    .lte('date', endDate)
    .order('date');
  if (error) throw error;
  return data;
}

export async function countReservationsByStatus(dateFilter) {
  const base = () => supabase.from('reservations').select('*', { count: 'exact', head: true });
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

  const [todayRes, activeRes, expiredRes, cancelledRes] = await Promise.all([
    base().eq('date', dateFilter || today),
    base().in('status', ['confirmed', 'active']),
    base().eq('status', 'expired'),
    base().eq('status', 'cancelled'),
  ]);
  for (const r of [todayRes, activeRes, expiredRes, cancelledRes]) if (r.error) throw r.error;
  return {
    today: todayRes.count ?? 0,
    active: activeRes.count ?? 0,
    expired: expiredRes.count ?? 0,
    cancelled: cancelledRes.count ?? 0,
  };
}

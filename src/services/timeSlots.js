import { supabase } from '../lib/supabaseClient.js';

export const WINDOW_MIN = '07:10';
export const WINDOW_MAX = '16:00';

/**
 * Validação client-side apenas para dar feedback rápido ao usuário.
 * A validação real e definitiva acontece no PostgreSQL via CHECK constraints,
 * então mesmo que alguém contorne o frontend, o banco recusa o registro.
 */
export function validateTimeSlot(start, end) {
  if (!start || !end) return 'Informe início e fim.';
  if (start < WINDOW_MIN) return `O horário não pode começar antes de ${WINDOW_MIN}.`;
  if (end > WINDOW_MAX) return `O horário não pode terminar depois de ${WINDOW_MAX}.`;
  if (end <= start) return 'O horário final deve ser maior que o inicial.';
  return null;
}

export async function listTimeSlots({ onlyActive = false } = {}) {
  let query = supabase.from('time_slots').select('*').order('order_index', { ascending: true });
  if (onlyActive) query = query.eq('active', true);
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

export async function createTimeSlot(payload) {
  const err = validateTimeSlot(payload.start_time, payload.end_time);
  if (err) throw new Error(err);
  const { data, error } = await supabase.from('time_slots').insert(payload).select().single();
  if (error) throw error;
  return data;
}

export async function updateTimeSlot(id, payload) {
  if (payload.start_time || payload.end_time) {
    const err = validateTimeSlot(payload.start_time, payload.end_time);
    if (err) throw new Error(err);
  }
  const { data, error } = await supabase.from('time_slots').update(payload).eq('id', id).select().single();
  if (error) throw error;
  return data;
}

export async function reorderTimeSlots(orderedIds) {
  const updates = orderedIds.map((id, index) =>
    supabase.from('time_slots').update({ order_index: index }).eq('id', id)
  );
  const results = await Promise.all(updates);
  const failed = results.find((r) => r.error);
  if (failed) throw failed.error;
}

export async function setTimeSlotActive(id, active) {
  return updateTimeSlot(id, { active });
}

export async function deleteTimeSlot(id) {
  const { error } = await supabase.from('time_slots').delete().eq('id', id);
  if (error) throw error;
}

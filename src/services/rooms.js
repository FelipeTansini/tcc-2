import { supabase } from '../lib/supabaseClient.js';

export async function listRooms({ onlyActive = false, search = '', page = 1, pageSize = 12 } = {}) {
  let query = supabase.from('rooms').select('*', { count: 'exact' }).order('name');
  if (onlyActive) query = query.eq('active', true);
  if (search) {
    query = query.or(
      `name.ilike.%${search}%,code.ilike.%${search}%,building.ilike.%${search}%,type.ilike.%${search}%`
    );
  }
  const from = (page - 1) * pageSize;
  query = query.range(from, from + pageSize - 1);
  const { data, error, count } = await query;
  if (error) throw error;
  return { data, count };
}

export async function getRoom(id) {
  const { data, error } = await supabase.from('rooms').select('*').eq('id', id).single();
  if (error) throw error;
  return data;
}

export async function createRoom(payload) {
  const { data, error } = await supabase.from('rooms').insert(payload).select().single();
  if (error) throw error;
  return data;
}

export async function updateRoom(id, payload) {
  const { data, error } = await supabase.from('rooms').update(payload).eq('id', id).select().single();
  if (error) throw error;
  return data;
}

export async function setRoomActive(id, active) {
  return updateRoom(id, { active });
}

export async function deleteRoom(id) {
  // Só é seguro excluir se não houver reservas associadas.
  // O banco também protege isso via foreign key (ON DELETE RESTRICT).
  const { error } = await supabase.from('rooms').delete().eq('id', id);
  if (error) throw error;
}

export async function countRoomsByStatus() {
  const { count: total, error: e1 } = await supabase
    .from('rooms')
    .select('*', { count: 'exact', head: true });
  const { count: active, error: e2 } = await supabase
    .from('rooms')
    .select('*', { count: 'exact', head: true })
    .eq('active', true);
  if (e1) throw e1;
  if (e2) throw e2;
  return { total: total ?? 0, active: active ?? 0, inactive: (total ?? 0) - (active ?? 0) };
}

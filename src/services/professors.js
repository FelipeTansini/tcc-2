import { supabase } from '../lib/supabaseClient.js';

export async function listProfessors({ search = '', page = 1, pageSize = 15 } = {}) {
  let query = supabase
    .from('professors')
    .select('*, profiles:profile_id(full_name, avatar_url)', { count: 'exact' })
    .order('full_name');
  if (search) {
    query = query.or(`full_name.ilike.%${search}%,email.ilike.%${search}%`);
  }
  const from = (page - 1) * pageSize;
  query = query.range(from, from + pageSize - 1);
  const { data, error, count } = await query;
  if (error) throw error;
  return { data, count };
}

/**
 * Pré-cadastra um professor pelo e-mail institucional, antes mesmo do primeiro login.
 * Quando o professor fizer login pela primeira vez com esse e-mail, o profile_id
 * será vinculado automaticamente (ver trigger link_professor_on_signup no schema.sql).
 */
export async function createProfessor({ full_name, email }) {
  const { data, error } = await supabase
    .from('professors')
    .insert({ full_name, email: email.toLowerCase().trim() })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function updateProfessor(id, payload) {
  const { data, error } = await supabase.from('professors').update(payload).eq('id', id).select().single();
  if (error) throw error;
  return data;
}

export async function setProfessorActive(id, active) {
  return updateProfessor(id, { active });
}

export async function deleteProfessor(id) {
  const { error } = await supabase.from('professors').delete().eq('id', id);
  if (error) throw error;
}

export async function countProfessors() {
  const { count: total, error: e1 } = await supabase
    .from('professors')
    .select('*', { count: 'exact', head: true });
  const { count: active, error: e2 } = await supabase
    .from('professors')
    .select('*', { count: 'exact', head: true })
    .eq('active', true);
  if (e1) throw e1;
  if (e2) throw e2;
  return { total: total ?? 0, active: active ?? 0 };
}

import { supabase } from '../lib/supabaseClient.js';

export async function listAuditLogs({ page = 1, pageSize = 20, search = '' } = {}) {
  let query = supabase
    .from('audit_logs')
    .select('*, profiles:actor_id(full_name, email)', { count: 'exact' })
    .order('created_at', { ascending: false });

  if (search) {
    query = query.or(`action.ilike.%${search}%,entity.ilike.%${search}%,description.ilike.%${search}%`);
  }

  const from = (page - 1) * pageSize;
  query = query.range(from, from + pageSize - 1);
  const { data, error, count } = await query;
  if (error) throw error;
  return { data, count };
}

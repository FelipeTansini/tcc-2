import { supabase } from '../lib/supabaseClient.js';

const DEFAULTS = {
  system_name: 'ReservaFácil',
  institution_name: '',
  institution_domain: '',
  timezone: 'America/Sao_Paulo',
  min_booking_notice_minutes: 30,
  min_cancel_notice_minutes: 30,
  max_future_reservations_per_professor: 5,
  allow_same_day_booking: true,
  time_window_start: '07:10',
  time_window_end: '16:00',
};

export async function getAllSettings() {
  const { data, error } = await supabase.from('system_settings').select('key, value, type, description');
  if (error) throw error;
  const result = { ...DEFAULTS };
  for (const row of data) {
    try {
      result[row.key] = typeof row.value === 'string' ? JSON.parse(row.value) : row.value;
    } catch {
      result[row.key] = row.value;
    }
  }
  return result;
}

export async function updateSetting(key, value, type = 'string') {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from('system_settings')
    .upsert(
      { key, value: JSON.stringify(value), type, updated_by: user?.id },
      { onConflict: 'key' }
    )
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function updateSettings(entries) {
  const results = await Promise.all(
    Object.entries(entries).map(([key, value]) => updateSetting(key, value))
  );
  return results;
}

import { supabase } from '../lib/supabaseClient.js';
import { countRoomsByStatus } from './rooms.js';
import { countProfessors } from './professors.js';
import { countReservationsByStatus, refreshExpiredReservations, listReservationsForRange } from './reservations.js';
import { todayInSaoPaulo } from '../utils/format.js';

export async function getAdminDashboardData() {
  await refreshExpiredReservations();

  const today = todayInSaoPaulo();
  const [rooms, professors, reservations] = await Promise.all([
    countRoomsByStatus(),
    countProfessors(),
    countReservationsByStatus(today),
  ]);

  // Salas mais usadas e horários mais usados (últimos 30 dias)
  const from = new Date();
  from.setDate(from.getDate() - 30);
  const fromStr = from.toISOString().slice(0, 10);
  const history = await listReservationsForRange(fromStr, today);

  const roomUsage = {};
  const slotUsage = {};
  for (const r of history) {
    const roomName = r.rooms?.name || 'Sala';
    const slotName = r.time_slots?.name || 'Horário';
    roomUsage[roomName] = (roomUsage[roomName] || 0) + 1;
    slotUsage[slotName] = (slotUsage[slotName] || 0) + 1;
  }
  const topRooms = Object.entries(roomUsage).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const topSlots = Object.entries(slotUsage).sort((a, b) => b[1] - a[1]).slice(0, 5);

  const { data: upcoming } = await supabase
    .from('reservations')
    .select('*, rooms(name), time_slots(name, start_time, end_time), profiles:user_id(full_name)')
    .in('status', ['confirmed', 'active'])
    .gte('date', today)
    .order('date')
    .limit(6);

  const { data: recent } = await supabase
    .from('reservations')
    .select('*, rooms(name), time_slots(name), profiles:user_id(full_name)')
    .order('created_at', { ascending: false })
    .limit(6);

  const utilizationRate = rooms.total ? Math.round((reservations.active / (rooms.total * 1)) * 100) : 0;

  return { rooms, professors, reservations, topRooms, topSlots, upcoming: upcoming || [], recent: recent || [], utilizationRate };
}

export async function getProfessorDashboardData() {
  await refreshExpiredReservations();
  const today = todayInSaoPaulo();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: todayReservations } = await supabase
    .from('reservations')
    .select('*, rooms(name), time_slots(name, start_time, end_time)')
    .eq('user_id', user.id)
    .eq('date', today)
    .order('created_at');

  const { data: upcoming } = await supabase
    .from('reservations')
    .select('*, rooms(name), time_slots(name, start_time, end_time)')
    .eq('user_id', user.id)
    .in('status', ['confirmed', 'active'])
    .gt('date', today)
    .order('date')
    .limit(6);

  const { data: recentExpired } = await supabase
    .from('reservations')
    .select('*, rooms(name), time_slots(name)')
    .eq('user_id', user.id)
    .eq('status', 'expired')
    .order('date', { ascending: false })
    .limit(4);

  const { count: availableRooms } = await supabase
    .from('rooms')
    .select('*', { count: 'exact', head: true })
    .eq('active', true);

  return {
    todayReservations: todayReservations || [],
    upcoming: upcoming || [],
    recentExpired: recentExpired || [],
    availableRooms: availableRooms ?? 0,
  };
}

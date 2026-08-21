import { supabase } from '../lib/supabaseClient.js';

/**
 * Faz login por e-mail/senha.
 */
export async function signInWithPassword(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

/**
 * Login social via Google. O Supabase cuida do redirecionamento.
 * Precisa estar habilitado no painel do Supabase (Auth > Providers > Google).
 */
export async function signInWithGoogle() {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${window.location.origin}/index.html`,
    },
  });
  if (error) throw error;
  return data;
}

export async function sendPasswordReset(email) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/login.html`,
  });
  if (error) throw error;
}

export async function signOut() {
  await supabase.auth.signOut();
  window.location.href = '/login.html';
}

export async function getSession() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session;
}

/**
 * Busca o profile (role, active, nome) do usuário autenticado.
 * A role NUNCA é decidida no frontend: ela vem da tabela profiles,
 * que só pode ser alterada por um admin (garantido por RLS + trigger no banco).
 */
export async function getCurrentProfile() {
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!user) return null;

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('id, full_name, email, role, active, avatar_url')
    .eq('id', user.id)
    .maybeSingle();

  if (error) throw error;

  if (!profile) {
    // Primeiro login: o trigger handle_new_user() do banco deveria ter criado o profile.
    // Se não existir, tratamos como acesso pendente/negado em vez de assumir uma role.
    return null;
  }

  return profile;
}

/**
 * Garante que existe sessão + profile ativo. Redireciona para o login quando não houver.
 * Use no topo de cada página protegida.
 */
export async function requireAuth() {
  const session = await getSession();
  if (!session) {
    window.location.href = '/login.html';
    return null;
  }

  const profile = await getCurrentProfile();
  if (!profile || !profile.active) {
    await supabase.auth.signOut();
    window.location.href = '/login.html?erro=acesso-negado';
    return null;
  }

  // Professores precisam existir e estar ativos na tabela professors,
  // além de terem um profile válido (regra 10 da especificação).
  if (profile.role === 'professor') {
    const { data: professor, error } = await supabase
      .from('professors')
      .select('id, active')
      .eq('profile_id', profile.id)
      .maybeSingle();
    if (error) throw error;
    if (!professor || !professor.active) {
      await supabase.auth.signOut();
      window.location.href = '/login.html?erro=professor-nao-cadastrado';
      return null;
    }
  }

  return profile;
}

export function requireAdmin(profile) {
  if (!profile || profile.role !== 'admin') {
    window.location.href = '/index.html#/dashboard';
    return false;
  }
  return true;
}

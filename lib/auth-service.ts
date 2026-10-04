'use client';

import { resolvePostLoginPath } from './post-login-routing';

import { supabase } from '@/lib/supabase';
import type { User, UserRole } from './auth-types';
import { USE_MOCK_DATA } from './config';

export type PendingOwnerInfo = {
  id: string;
  email: string;
  fullName: string;
};

export type AuthErrorShape = {
  message: string;
  code?: string;
};

function mapSupabaseError(message: string): string {
  if (/Invalid login credentials/i.test(message)) return 'E-mail ou senha incorretos.';
  if (/User already registered/i.test(message)) return 'Já existe uma conta com este e-mail.';
  if (/Password should be at least/i.test(message)) return 'A senha deve ter pelo menos 6 caracteres.';
  if (/Email not confirmed/i.test(message)) return 'E-mail ainda não confirmado. Use Reenviar confirmação ou entre com Google se esta foi a forma de cadastro.';
  const recoveryCooldown = message.match(/only request this after\s+(\d+)\s+seconds/i);
  if (recoveryCooldown) return `Aguarde ${recoveryCooldown[1]} segundos antes de pedir outro link de recuperação.`;
  if (/rate limit|too many|security purposes/i.test(message)) return 'Limite de tentativas atingido. Aguarde alguns minutos antes de tentar novamente.';
  if (/sending.*email|smtp|email address not authorized/i.test(message)) return 'Não foi possível enviar o e-mail de confirmação. Entre em contato com o suporte.';
  return 'Não foi possível concluir. Tente novamente.';
}

export function isMockMode(): boolean {
  return USE_MOCK_DATA;
}

async function fetchProfile(userId: string): Promise<User | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, email, full_name, role, status, barbershop_id, avatar_url')
    .eq('id', userId)
    .maybeSingle();
  if (error) {
    console.error('[auth] Falha ao ler o perfil no banco:', error.message, error.code);
    return null;
  }
  if (!data) {
    console.warn(
      '[auth] Nenhum perfil encontrado para o usuário',
      userId,
      '— confirme que a linha em profiles tem o MESMO id do usuário em auth.users (Authentication > Users).',
    );
    return null;
  }
  console.log('[auth] Perfil carregado:', {
    id: data.id,
    role: data.role,
    status: data.status,
    barbershop_id: data.barbershop_id,
  });
  return {
    id: data.id,
    email: data.email,
    name: data.full_name || data.email.split('@')[0],
    role: (data.role as UserRole) ?? 'client',
    status: (data.status as 'pending' | 'active' | 'disabled') ?? 'active',
    barbershopId: (data.barbershop_id as string | null) ?? undefined,
    avatarUrl: data.avatar_url ?? undefined,
  };
}

export async function getSessionUser(): Promise<User | null> {
  if (USE_MOCK_DATA) {
    const { getCurrentUser } = await import('./auth-mock');
    return getCurrentUser();
  }
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user?.id;
  if (!userId) {
    console.log('[auth] getSessionUser: nenhuma sessão ativa (cookie de sessão ausente ou expirado).');
    return null;
  }
  console.log('[auth] getSessionUser: sessão encontrada para', userId);
  return fetchProfile(userId);
}

export async function onAuthChange(
  cb: (user: User | null) => void,
): Promise<() => void> {
  if (USE_MOCK_DATA) {
    const { subscribeMockUser } = await import('./auth-mock');
    return subscribeMockUser(cb);
  }
  const { data } = supabase.auth.onAuthStateChange(async (event) => {
    console.log('[auth] onAuthStateChange — evento:', event);
    // The callback runs synchronously during event processing — async work
    // must be wrapped to avoid a supabase-js deadlock.
    void (async () => {
      if (event === 'SIGNED_OUT') {
        cb(null);
        return;
      }
      const { data: s } = await supabase.auth.getSession();
      const userId = s.session?.user?.id;
      if (!userId) {
        console.log('[auth] onAuthStateChange: sem usuário na sessão — limpando estado.');
        cb(null);
        return;
      }
      cb(await fetchProfile(userId));
    })();
  });
  return () => data.subscription.unsubscribe();
}

export async function loginWithEmail(
  email: string,
  password: string,
): Promise<User> {
  if (USE_MOCK_DATA) {
    const m = await import('./auth-mock');
    return m.loginWithEmail(email, password).user;
  }
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw { message: mapSupabaseError(error.message), code: error.code } as AuthErrorShape;
  const user = await fetchProfile(data.user.id);
  if (!user) throw { message: 'Conta não encontrada.' } as AuthErrorShape;
  return user;
}

export async function loginWithGoogle(signupRole?: 'owner' | 'client'): Promise<void> {
  if (USE_MOCK_DATA) {
    throw { message: 'Login com Google indisponível no modo demonstração.' } as AuthErrorShape;
  }
  // The OAuth round-trip lands on /auth/callback, which exchanges the code for
  // a session, resolves the profile's role server-side and redirects straight
  // to the user's area (client booking page or the admin dashboard).
  // Keep the OAuth redirect URL unchanged so Supabase's exact allow-list entry
  // still works. This short-lived cookie carries signup intent to the callback.
  if (typeof window !== 'undefined') {
    document.cookie = `fluxo-real-oauth-signup=${signupRole ?? 'login'}; Path=/auth/callback; Max-Age=600; SameSite=Lax${window.location.protocol === 'https:' ? '; Secure' : ''}`;
  }
  const redirectTo =
    typeof window !== 'undefined'
      ? `${window.location.origin}/auth/callback`
      : undefined;
  console.log('[auth] signInWithOAuth redirectTo:', redirectTo);
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo },
  });
  if (error) {
    if (typeof window !== 'undefined') {
      document.cookie = 'fluxo-real-oauth-signup=; Path=/auth/callback; Max-Age=0';
    }
    console.error('[auth] Google Auth Error:', JSON.stringify(error, null, 2));
    throw { message: mapSupabaseError(error.message) } as AuthErrorShape;
  }
}

export async function signUpWithEmail(
  email: string,
  password: string,
  name: string,
  role: UserRole,
): Promise<{ user: User; pending: boolean }> {
  if (USE_MOCK_DATA) {
    const m = await import('./auth-mock');
    return { user: m.signUpWithEmail(email, password, name, role), pending: false };
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: name, requested_role: role },
      emailRedirectTo:
        typeof window !== 'undefined' ? `${window.location.origin}/auth/callback` : undefined,
    },
  });

  if (error) throw { message: mapSupabaseError(error.message), code: error.code } as AuthErrorShape;
  if (!data.user) throw { message: 'Não foi possível criar a conta.' } as AuthErrorShape;
  if (data.user.identities?.length === 0) {
    throw { message: 'Se você já possui cadastro, entre com a forma usada anteriormente (Google ou senha). Solicite o reenvio somente se a confirmação estiver pendente.' } as AuthErrorShape;
  }

  // The on_auth_user_created trigger already created the profile row; read it
  // back to know whether the account starts pending (owner/staff) or active.
  let user = await fetchProfile(data.user.id);
  if (!user) {
    user = {
      id: data.user.id,
      email,
      name,
      role,
      status: role === 'client' ? 'active' : 'pending',
    };
  }
  return { user, pending: user.status === 'pending' };
}

export async function resendConfirmation(email: string): Promise<void> {
  const { error } = await supabase.auth.resend({
    type: 'signup', email: email.trim(),
    options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
  });
  if (error) throw { message: mapSupabaseError(error.message), code: error.code } as AuthErrorShape;
}

export async function requestPasswordRecovery(email: string): Promise<void> {
  if (USE_MOCK_DATA) {
    throw { message: 'Recuperação de senha indisponível no modo demonstração.' } as AuthErrorShape;
  }
  if (typeof window === 'undefined') {
    throw { message: 'Não foi possível iniciar a recuperação de senha.' } as AuthErrorShape;
  }

  // The short-lived intent cookie survives the email round trip when the user
  // opens the message in the same browser. The callback exchanges the one-time
  // PKCE code and then routes directly to the password form.
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `fluxo-real-password-recovery=1; Path=/auth/callback; Max-Age=600; SameSite=Lax${secure}`;
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${window.location.origin}/auth/callback`,
  });
  if (error) {
    document.cookie = `fluxo-real-password-recovery=; Path=/auth/callback; Max-Age=0; SameSite=Lax${secure}`;
    throw { message: mapSupabaseError(error.message), code: error.code } as AuthErrorShape;
  }
}

export async function signOutUser(): Promise<void> {
  if (USE_MOCK_DATA) {
    const m = await import('./auth-mock');
    m.signOut();
    return;
  }
  const { error } = await supabase.auth.signOut();
  if (error) throw { message: mapSupabaseError(error.message), code: error.code } as AuthErrorShape;
}

// ---- Owner onboarding / approvals ----

export async function createBarbershopForOwner(
  slug: string,
  name: string,
): Promise<string> {
  const { data, error } = await supabase.rpc('create_barbershop_for_owner', {
    p_slug: slug,
    p_name: name,
  });
  if (error) {
    const msg = /duplicate/i.test(error.message) || error.code === '23505'
      ? 'Este endereço (slug) já está em uso. Escolha outro.'
      : /inválido/i.test(error.message)
        ? 'Endereço inválido: use letras minúsculas, números e hífen.'
        : 'Não foi possível criar a barbearia. Tente novamente.';
    throw { message: msg } as AuthErrorShape;
  }
  return data as string;
}

// ---- Staff invites (owner generates a link/code) ----

export type StaffInvite = {
  code: string;
  expiresAt: string;
  createdAt: string;
};

// In-memory single-use invite handled via staff_members? For now, invites are
// code-based: the owner shares the code and the staff member types it at
// signup. Validation happens in redeemStaffInvite.
export async function generateStaffInvite(): Promise<StaffInvite> {
  const shop = await getMyShop();
  if (!shop) {
    throw { message: 'Crie sua barbearia antes de convidar a equipe.' } as AuthErrorShape;
  }

  const code = `FR-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;

  const { error } = await supabase.from('staff_invites').insert({
    code,
    barbershop_id: shop.id,
    expires_at: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7).toISOString(),
  });
  if (error) {
    throw { message: 'Não foi possível gerar o convite. Tente novamente.' } as AuthErrorShape;
  }
  return { code, expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7).toISOString(), createdAt: new Date().toISOString() };
}

export async function redeemStaffInvite(
  code: string,
): Promise<{ barbershopName: string } | null> {
  // Validating lookup happens via the same atomic claim — a valid code is
  // consumed immediately upon confirmation in the UI flow.
  const { data, error } = await supabase.rpc('claim_staff_invite', {
    p_code: code.trim(),
  });
  if (error) return null;
  return { barbershopName: (data as string) ?? 'Barbearia' };
}

export async function getMyShop(): Promise<{
  id: string;
  slug: string;
  name: string;
  logoUrl: string | null;
  bannerUrl: string | null;
  primaryColor: string;
  accentColor: string;
  address: string | null;
  city: string | null;
  phone: string | null;
  whatsapp: string | null;
  instagram: string | null;
} | null> {
  const { data, error } = await supabase.rpc('get_my_barbershop');
  if (error || !data || data.length === 0) return null;
  const s = data[0];
  return {
    id: s.id,
    slug: s.slug,
    name: s.name,
    logoUrl: s.logo_url,
    bannerUrl: s.banner_url,
    primaryColor: s.primary_color,
    accentColor: s.accent_color,
    address: s.address,
    city: s.city,
    phone: s.phone,
    whatsapp: s.whatsapp,
    instagram: s.instagram,
  };
}

export function getRedirectPathForUser(user: User): string {
  return resolvePostLoginPath(user);
}


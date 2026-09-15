export type UserRole = 'owner' | 'staff' | 'client';

export type User = {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  status?: 'pending' | 'active' | 'disabled';
  barbershopId?: string;
  avatarUrl?: string;
  professionalId?: string;
};

export type AuthSession = {
  user: User;
  token: string;
  expiresAt: number;
};

export const ROLE_LABELS: Record<UserRole, string> = {
  owner: 'Proprietário',
  staff: 'Colaborador',
  client: 'Cliente',
};

export function isBackofficeRole(role: UserRole): boolean {
  return role === 'owner' || role === 'staff';
}

export function isOwner(role: UserRole): boolean {
  return role === 'owner';
}

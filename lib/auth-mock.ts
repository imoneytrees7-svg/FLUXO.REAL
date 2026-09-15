// Local demo-mode authentication (NEXT_PUBLIC_USE_MOCK_DATA=true only).
import type { User, UserRole } from './auth-types';

const SESSION_KEY = 'fluxo-real-session';
const SESSION_TTL = 1000 * 60 * 60 * 8;

type MockUser = User & { password: string };

const mockUsers: MockUser[] = [
  { id: 'owner-001', email: 'admin@barbearia.com', name: 'Administrador', role: 'owner', password: 'admin123' },
  { id: 'staff-001', email: 'rafael@barbearia.com', name: 'Rafael Almeida', role: 'staff', professionalId: 'rafael', password: 'rafael123' },
  { id: 'client-001', email: 'cliente@barbearia.com', name: 'João Cliente', role: 'client', password: 'cliente123' },
];

type Listener = (user: User | null) => void;
const listeners = new Set<Listener>();

function createSession(user: User): { user: User; expiresAt: number } {
  return { user, expiresAt: Date.now() + SESSION_TTL };
}

function persistSession(user: User): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(SESSION_KEY, JSON.stringify(createSession(user)));
}

function clearSession(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(SESSION_KEY);
}

function notify(): void {
  const user = getCurrentUser();
  listeners.forEach((l) => l(user));
}

export function loginWithEmail(email: string, password: string): { user: User } {
  const found = mockUsers.find(
    (u) => u.email.toLowerCase() === email.toLowerCase() && u.password === password,
  );
  if (!found) throw new Error('E-mail ou senha incorretos.');
  const { password: _pw, ...safeUser } = found;
  persistSession(safeUser);
  notify();
  return { user: safeUser };
}

export function signUpWithEmail(
  email: string,
  password: string,
  name: string,
  role: UserRole,
): User {
  const exists = mockUsers.some((u) => u.email.toLowerCase() === email.toLowerCase());
  if (exists) throw new Error('Já existe uma conta com este e-mail.');
  const newUser: User = { id: `${role}-${Date.now()}`, email, name, role, status: 'active' };
  mockUsers.push({ ...newUser, password });
  persistSession(newUser);
  notify();
  return newUser;
}

export function getCurrentUser(): User | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw) as { user: User; expiresAt: number };
    if (Date.now() > session.expiresAt) {
      clearSession();
      return null;
    }
    return session.user;
  } catch {
    return null;
  }
}

export function signOut(): void {
  clearSession();
  notify();
}

export function subscribeMockUser(cb: Listener): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

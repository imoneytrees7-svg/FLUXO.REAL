'use client';

import { useEffect, useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Scissors, Loader2, ArrowRight, Store } from 'lucide-react';
import { getSessionUser, createBarbershopForOwner, signOutUser } from '@/lib/auth-service';
import { FullScreenLoader } from '@/components/auth/full-screen-loader';
import type { User } from '@/lib/auth-types';

export default function CriarBarbeariaPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const ownerSignup = new URLSearchParams(window.location.search).get('signup') === 'owner';
    void getSessionUser().then((u) => {
      if (!u) {
        router.replace('/login');
        return;
      }
      if (u.status === 'disabled') {
        router.replace('/login');
        return;
      }
      if (u.role === 'staff') {
        router.replace('/aguardando-aprovacao');
        return;
      }
      if (u.role === 'client' && !ownerSignup) {
        router.replace('/agendar/barbearia-navalha');
        return;
      }
      if (u.barbershopId) {
        router.replace(u.status === 'pending' ? '/aguardando-aprovacao' : '/admin/dashboard');
        return;
      }
      setUser(u);
      setChecking(false);
    });
  }, [router]);

  const slugify = (v: string) =>
    v
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 50);

  const handleNameChange = (v: string) => {
    setName(v);
    if (!slugTouched) setSlug(slugify(v));
  };
  const [slugTouched, setSlugTouched] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !slug.trim()) return;
    setSaving(true);
    setError('');
    try {
      await createBarbershopForOwner(slug, name.trim());
      window.location.replace('/admin/dashboard');
    } catch (err) {
      const shape = err as { message?: string };
      setError(shape?.message || 'Não foi possível criar a barbearia.');
      setSaving(false);
    }
  };

  const handleBackToLogin = async () => {
    setLeaving(true);
    setError('');
    try {
      await signOutUser();
      router.replace('/login?manual=1');
      router.refresh();
    } catch {
      setError('Não foi possível encerrar a sessão. Tente novamente.');
      setLeaving(false);
    }
  };

  if (checking) return <FullScreenLoader />;

  return (
    <div className="flex min-h-screen items-center justify-center bg-chumbo-950 px-4 py-12">
      <div className="w-full max-w-md">
        <div className="rounded-2xl border border-chumbo-700 bg-chumbo-900 p-8 shadow-card animate-fade-in-up">
          <div className="mb-6 flex flex-col items-center text-center">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-couro-600 shadow-lg">
              <Store className="h-7 w-7 text-white" strokeWidth={2} />
            </div>
            <h1 className="font-display text-2xl font-800 text-white tracking-tight">
              Criar sua barbearia
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              {user?.name?.split(' ')[0]}, vamos configurar sua unidade em segundos.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-zinc-300">
                Nome da barbearia
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="Ex: Barbearia Navalha de Ouro"
                className="w-full rounded-lg border border-chumbo-700 bg-chumbo-950 px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none transition-colors focus:border-couro-500 focus:ring-1 focus:ring-couro-500"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-zinc-300">
                Endereço público (link de agendamento)
              </label>
              <div className="flex items-center overflow-hidden rounded-lg border border-chumbo-700 bg-chumbo-950 transition-colors focus-within:border-couro-500 focus-within:ring-1 focus-within:ring-couro-500">
                <span className="border-r border-chumbo-700 bg-chumbo-900 px-3 py-2.5 text-xs text-zinc-500">
                  /agendar/
                </span>
                <input
                  type="text"
                  required
                  value={slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setSlug(slugify(e.target.value));
                  }}
                  placeholder="barbearia-navalha"
                  className="w-full bg-transparent px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none"
                />
              </div>
              <p className="mt-1 text-[11px] text-zinc-500">
                Seus clientes acessam: <span className="text-zinc-400">/agendar/{slug || 'sua-barbearia'}</span>
              </p>
            </div>

            {error && (
              <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-400">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={!name.trim() || !slug.trim() || saving}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-couro-600 py-3 text-sm font-bold text-white transition-colors hover:bg-couro-500 disabled:opacity-60"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Criando...
                </>
              ) : (
                <>
                  Criar barbearia
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        </div>

        <div className="mt-4 text-center">
          <button
            type="button"
            onClick={handleBackToLogin}
            disabled={leaving}
            className="text-xs text-zinc-500 transition-colors hover:text-zinc-300 disabled:opacity-60"
          >
            {leaving ? 'Saindo…' : 'Sair e voltar para o login'}
          </button>
        </div>
      </div>
    </div>
  );
}

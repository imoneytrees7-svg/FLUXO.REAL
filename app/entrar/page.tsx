'use client';

import { useState, FormEvent, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Scissors, Mail, Lock, Eye, EyeOff, Loader2 } from 'lucide-react';
import { loginWithEmail } from '@/lib/auth-service';
import { resolvePostLoginPath } from '@/lib/post-login-routing';
import { isPlatformAdmin } from '@/lib/platform-admin';
import { getShopSettings, subscribeShopSettings } from '@/lib/settings-service';

export default function CustomerLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [shopName, setShopName] = useState(getShopSettings().name);

  useEffect(() => subscribeShopSettings(() => setShopName(getShopSettings().name)), []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await loginWithEmail(email, password);
      if (await isPlatformAdmin(user.id)) {
        router.replace('/admin/sistema');
        router.refresh();
        return;
      }
      router.push(resolvePostLoginPath(user));
      router.refresh();
    } catch (err) {
      const shape = err as { message?: string };
      setError(shape?.message || 'Ocorreu um erro.');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-chumbo-950 px-4 py-12">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -right-40 h-96 w-96 rounded-full bg-couro-600/10 blur-3xl" />
      </div>
      <div className="relative w-full max-w-md">
        <div className="rounded-2xl border border-chumbo-700 bg-chumbo-800 p-8 shadow-card animate-fade-in-up">
          <div className="mb-6 flex flex-col items-center text-center">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-couro-600 shadow-lg">
              <Scissors className="h-7 w-7 text-white" strokeWidth={2} />
            </div>
            <h1 className="font-display text-2xl font-800 text-white tracking-tight">{shopName}</h1>
            <p className="mt-1 text-sm text-zinc-400">Área do cliente</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-zinc-300">E-mail</label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@email.com"
                  className="w-full rounded-lg border border-chumbo-700 bg-chumbo-900 py-2.5 pl-10 pr-3 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none transition-colors focus:border-couro-500 focus:ring-1 focus:ring-couro-500"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-zinc-300">Senha</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-chumbo-700 bg-chumbo-900 py-2.5 pl-10 pr-10 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none transition-colors focus:border-couro-500 focus:ring-1 focus:ring-couro-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 transition-colors hover:text-zinc-300"
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-400">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-couro-600 py-3 text-sm font-semibold text-white transition-colors hover:bg-couro-700 disabled:opacity-70"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Aguarde...
                </>
              ) : (
                'Entrar'
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Loader2, Lock, CheckCircle2 } from 'lucide-react';
import { FluxoRealLogo } from '@/components/brand/fluxo-real-logo';
import { supabase } from '@/lib/supabase';

export default function RedefinirSenhaPage() {
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return;
      if (sessionError || !data.session) {
        setError('Este link de recuperação expirou ou já foi usado. Solicite um novo link.');
        return;
      }
      setReady(true);
    });
    return () => { active = false; };
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    if (password !== confirmation) {
      setError('As senhas não coincidem.');
      return;
    }
    if (password.length < 8) {
      setError('Escolha uma senha com pelo menos 8 caracteres.');
      return;
    }

    setLoading(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      setError(/password/i.test(updateError.message)
        ? 'A senha não atende aos requisitos de segurança. Escolha outra senha.'
        : 'Não foi possível atualizar a senha. Solicite um novo link e tente novamente.');
      setLoading(false);
      return;
    }

    setSuccess(true);
    setLoading(false);
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-chumbo-900 px-4 py-12">
      <section className="w-full max-w-md rounded-2xl border border-chumbo-700 bg-chumbo-800 p-8 shadow-card">
        <header className="mb-7 text-center">
          <div className="mb-2 flex justify-center"><FluxoRealLogo className="text-2xl" /></div>
          <h1 className="font-display text-2xl font-bold text-white">
            {success ? 'Senha atualizada' : 'Redefinir senha'}
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            {success ? 'Agora entre usando sua nova senha.' : 'Escolha uma nova senha para sua conta Fluxo Real.'}
          </p>
        </header>

        {success ? (
          <div className="space-y-5 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" />
            <Link href="/login?manual=1" className="block rounded-lg bg-couro-600 py-3 text-sm font-semibold text-white hover:bg-couro-700">
              Ir para o login
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {!ready && !error && (
              <p className="flex items-center justify-center gap-2 text-sm text-zinc-400">
                <Loader2 className="h-4 w-4 animate-spin" /> Validando o link de recuperação…
              </p>
            )}
            {ready && (
              <>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-zinc-300">Nova senha</span>
                  <span className="relative block">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                    <input type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-lg border border-chumbo-700 bg-chumbo-900 py-2.5 pl-10 pr-3 text-sm text-zinc-100 outline-none focus:border-couro-500 focus:ring-1 focus:ring-couro-500" />
                  </span>
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-zinc-300">Confirmar nova senha</span>
                  <span className="relative block">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                    <input type="password" autoComplete="new-password" required minLength={8} value={confirmation} onChange={(e) => setConfirmation(e.target.value)} className="w-full rounded-lg border border-chumbo-700 bg-chumbo-900 py-2.5 pl-10 pr-3 text-sm text-zinc-100 outline-none focus:border-couro-500 focus:ring-1 focus:ring-couro-500" />
                  </span>
                </label>
                <button type="submit" disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-lg bg-couro-600 py-3 text-sm font-semibold text-white hover:bg-couro-700 disabled:opacity-70">
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  {loading ? 'Atualizando…' : 'Salvar nova senha'}
                </button>
              </>
            )}
            {error && (
              <div className="space-y-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-3 text-center text-sm text-red-300">
                <p>{error}</p>
                <Link href="/login?manual=1" className="inline-block font-medium text-couro-300 underline">Voltar ao login e solicitar outro link</Link>
              </div>
            )}
          </form>
        )}
      </section>
    </main>
  );
}

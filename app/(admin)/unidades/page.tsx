'use client';

import { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { OwnerGate } from '@/components/auth/owner-gate';
import { supabase } from '@/lib/supabase';
import type { BillingState } from '@/lib/billing-plans';

type Unit = { id: string; name: string; slug: string };

export default function UnidadesPage() {
  const [units, setUnits] = useState<Unit[]>([]);
  const [currentId, setCurrentId] = useState('');
  const [plan, setPlan] = useState<BillingState | null>(null);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [unitsResponse, statusResponse] = await Promise.all([
        fetch('/api/billing/units', { cache: 'no-store' }),
        fetch('/api/billing/status', { cache: 'no-store' }),
      ]);
      if (!unitsResponse.ok || !statusResponse.ok) throw new Error('Falha ao carregar unidades.');
      const result = await unitsResponse.json() as { units: Unit[]; currentId: string };
      setUnits(result.units); setCurrentId(result.currentId);
      setPlan(await statusResponse.json() as BillingState);
    } catch { setError('Não foi possível carregar as unidades. Atualize a página.'); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function addUnit(event: React.FormEvent) {
    event.preventDefault(); setError(''); setBusy(true);
    try {
      const { error: dbError } = await supabase.rpc('create_empire_unit', {
        p_slug: slug.trim().toLowerCase(), p_name: name.trim(),
      });
      if (dbError) throw dbError;
      setName(''); setSlug(''); await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Não foi possível criar a unidade.'); }
    finally { setBusy(false); }
  }

  async function switchUnit(id: string) {
    setError(''); setBusy(true);
    const { error: dbError } = await supabase.rpc('switch_empire_unit', { p_shop_id: id });
    if (dbError) { setError(dbError.message); setBusy(false); return; }
    // Full navigation drops shop-scoped caches and reloads all RLS queries.
    window.location.assign('/admin/dashboard');
  }

  return <OwnerGate><AppShell><div className="max-w-3xl">
    <h1 className="font-display text-3xl font-bold text-white">Unidades</h1>
    <p className="mb-7 mt-2 text-sm text-zinc-400">Cada unidade tem agenda, profissionais e clientes separados. O plano Empire cobre as unidades da sua conta.</p>
    {error && <p role="alert" className="mb-4 rounded-lg border border-red-500/40 p-3 text-red-300">{error}</p>}
    <div className="space-y-3">{units.map(unit => <div key={unit.id} className="flex items-center justify-between gap-3 rounded-xl border border-chumbo-700 bg-chumbo-800 p-4">
      <div><h2 className="font-semibold text-white">{unit.name}</h2><p className="text-xs text-zinc-400">{unit.slug}</p></div>
      <button disabled={busy || unit.id === currentId} onClick={() => void switchUnit(unit.id)} className="rounded-lg border border-couro-600 px-3 py-2 text-sm font-semibold text-couro-300 disabled:opacity-50">{unit.id === currentId ? 'Unidade atual' : 'Acessar'}</button>
    </div>)}</div>
    {plan?.plan === 'empire' && <form onSubmit={e => void addUnit(e)} className="mt-7 rounded-xl border border-couro-600/40 bg-chumbo-900 p-5">
      <h2 className="mb-4 font-display text-lg font-bold text-white">Adicionar unidade</h2>
      <label className="mb-3 block text-sm text-zinc-300">Nome da barbearia<input required minLength={2} maxLength={100} value={name} onChange={e => setName(e.target.value)} className="mt-1 w-full rounded-lg border border-chumbo-700 bg-chumbo-950 p-3 text-white" /></label>
      <label className="mb-4 block text-sm text-zinc-300">Endereço do link<input required minLength={3} maxLength={63} pattern="[a-z0-9][a-z0-9-]{2,62}" value={slug} onChange={e => setSlug(e.target.value.toLowerCase())} placeholder="minha-nova-unidade" className="mt-1 w-full rounded-lg border border-chumbo-700 bg-chumbo-950 p-3 text-white" /></label>
      <button disabled={busy} className="rounded-lg bg-couro-600 px-4 py-3 text-sm font-bold text-chumbo-950 disabled:opacity-50">Criar unidade</button>
    </form>}
    {plan && plan.plan !== 'empire' && <p className="mt-6 text-sm text-amber-300">Para criar ou usar unidades adicionais, assine o Empire. A unidade principal continua acessível.</p>}
  </div></AppShell></OwnerGate>;
}

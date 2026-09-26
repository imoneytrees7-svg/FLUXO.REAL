import Link from 'next/link';
import { Check, Crown, Scissors } from 'lucide-react';
import { BILLING_PLANS, type BillingPlan } from '@/lib/billing-plans';

const ids: BillingPlan[] = ['starter', 'pro', 'empire'];

export default function PublicPlansPage() {
  const available = process.env.BILLING_ENABLED === 'true';
  return <div className="min-h-screen bg-chumbo-950 px-5 py-10 text-white">
    <header className="mx-auto flex max-w-6xl items-center justify-between">
      <Link href="/" className="flex items-center gap-2 font-display text-xl font-bold"><Scissors className="text-couro-300" /> Fluxo Real</Link>
      <Link href="/login?area=admin" className="text-sm font-semibold text-couro-300">Entrar no painel</Link>
    </header>
    <main className="mx-auto max-w-6xl py-16">
      <div className="mb-12 max-w-2xl">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-couro-600/40 px-3 py-1 text-xs font-semibold text-couro-300"><Crown className="h-3.5 w-3.5" /> Planos para cada fase da sua barbearia</div>
        <h1 className="font-display text-4xl font-extrabold sm:text-5xl">Seu negócio em fluxo, no seu ritmo.</h1>
        <p className="mt-4 text-zinc-400">Escolha seu plano mensal. Após contratar, você gerencia pagamentos e upgrades dentro do dashboard.</p>
      </div>
      <div className="grid gap-5 md:grid-cols-3">
        {ids.map(id => {
          const p = BILLING_PLANS[id];
          return <article key={id} className={`flex flex-col rounded-2xl border p-6 ${id === 'pro' ? 'border-couro-500 bg-chumbo-800' : 'border-chumbo-700 bg-chumbo-900'}`}>
            {id === 'pro' && <span className="mb-3 text-xs font-bold uppercase tracking-wide text-couro-300">Mais escolhido</span>}
            <h2 className="font-display text-2xl font-bold">{p.name}</h2>
            <p className="my-5"><strong className="font-display text-4xl">R$ {p.price}</strong><span className="text-zinc-400">/mês</span></p>
            <ul className="mb-8 flex-1 space-y-3">{p.features.map(feature => <li key={feature} className="flex gap-2 text-sm text-zinc-300"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />{feature}</li>)}</ul>
            {available ? <Link href="/login?area=admin&redirect=%2Fplano" className="rounded-xl bg-couro-600 px-4 py-3 text-center text-sm font-bold text-chumbo-950 hover:bg-couro-500">Criar conta e escolher {p.name}</Link> : <span className="rounded-xl border border-chumbo-700 px-4 py-3 text-center text-sm text-zinc-400">Assinaturas em preparação</span>}
          </article>;
        })}
      </div>
      <p className="mt-7 text-xs text-zinc-500">Cobrança mensal recorrente após sua confirmação no checkout. Você pode gerenciar ou cancelar sua assinatura no painel.</p>
    </main>
  </div>;
}

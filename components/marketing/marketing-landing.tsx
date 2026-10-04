import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight, ArrowUpRight, CalendarDays, Check, ChevronDown,
  Crown, LayoutDashboard, MapPin, Scissors, ShieldCheck, Users,
  WalletCards,
} from 'lucide-react';
import { FluxoRealLogo } from '@/components/brand/fluxo-real-logo';

const plans = [
  {
    name: 'Starter', price: 49,
    description: 'O essencial para organizar a rotina do seu negócio de beleza.',
    features: ['Agenda online para até 3 profissionais', 'Links de agendamento para compartilhar', 'Controle básico da operação'],
    featured: false,
  },
  {
    name: 'Pro VIP', price: 97,
    description: 'Mais espaço para crescer e cuidar dos seus clientes.',
    features: ['Todos os recursos do Starter', 'Profissionais ilimitados', 'Clientes VIP e CRM', 'Personalização da marca'],
    featured: true,
  },
  {
    name: 'Empire', price: 197,
    description: 'Uma visão organizada de mais de uma unidade.',
    features: ['Todos os recursos do Pro VIP', 'Gestão de múltiplas unidades', 'Comissões avançadas'],
    featured: false,
  },
] as const;

const questions = [
  {
    question: 'O que é o Fluxo Real e para quem ele é indicado?',
    answer: 'O Fluxo Real é um sistema de gestão para barbearias e salões de beleza. Ele reúne agenda, clientes, profissionais, serviços e financeiro para ajudar proprietários e equipes a organizar a operação.',
  },
  {
    question: 'Como os clientes fazem um agendamento?',
    answer: 'Os clientes acessam o link público de agendamento do seu estabelecimento. Você pode compartilhar esse link nos seus canais de atendimento para facilitar o acesso à agenda.',
  },
  {
    question: 'Posso cadastrar os serviços e os profissionais da minha barbearia?',
    answer: 'Sim. Você pode organizar os serviços oferecidos e os profissionais que fazem parte da equipe, de acordo com os limites do plano escolhido.',
  },
  {
    question: 'Consigo organizar os horários de atendimento?',
    answer: 'Sim. A agenda permite organizar os horários do estabelecimento e acompanhar os atendimentos, reunindo a rotina de agendamentos em um só lugar.',
  },
  {
    question: 'O Fluxo Real ajuda na gestão dos clientes?',
    answer: 'Sim. O sistema centraliza os cadastros dos clientes. O plano Pro VIP também prevê recursos de clientes VIP e CRM, incluídos no Empire.',
  },
  {
    question: 'É possível acompanhar o financeiro da barbearia?',
    answer: 'Sim. O sistema reúne informações financeiras da operação para facilitar o acompanhamento do movimento do estabelecimento. Os recursos disponíveis variam conforme o plano.',
  },
  {
    question: 'Qual é a diferença entre os planos Starter, Pro VIP e Empire?',
    answer: 'O Starter prevê até 3 profissionais, agenda online e gestão básica. O Pro VIP amplia a oferta com profissionais ilimitados, clientes VIP, CRM e personalização da marca. O Empire inclui os recursos do Pro VIP, múltiplas unidades e comissões avançadas.',
  },
  {
    question: 'Posso gerenciar mais de uma unidade?',
    answer: 'A gestão de múltiplas unidades está prevista no plano Empire, voltado a negócios que precisam acompanhar a operação de mais de uma unidade.',
  },
  {
    question: 'Quanto custam os planos e já posso contratar?',
    answer: 'As mensalidades previstas são R$ 49 para o Starter, R$ 97 para o Pro VIP e R$ 197 para o Empire. As assinaturas estão em preparação; a contratação ainda não está disponível nesta página.',
  },
  {
    question: 'Quais são os primeiros passos para organizar minha barbearia no sistema?',
    answer: 'O fluxo de configuração começa pelo cadastro da empresa. Depois, você organiza profissionais, serviços e horários e compartilha o link público de agendamento com seus clientes.',
  },
] as const;

export function MarketingLanding() {
  return (
    <div className="min-h-screen overflow-hidden bg-chumbo-950 text-zinc-100">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-couro-300 focus:px-4 focus:py-3 focus:text-chumbo-950">
        Ir para o conteúdo
      </a>

      <header className="sticky top-0 z-20 border-b border-white/10 bg-chumbo-950/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-5 py-4 sm:gap-5 sm:px-8 lg:px-10">
          <Link href="/" aria-label="Fluxo Real, início" className="text-2xl sm:text-[1.7rem]">
            <FluxoRealLogo />
          </Link>
          <nav aria-label="Navegação principal" className="hidden items-center gap-8 text-sm font-medium text-zinc-300 md:flex">
            <a href="#recursos" className="transition-colors hover:text-couro-300 focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-couro-300">Recursos</a>
            <a href="#planos" className="transition-colors hover:text-couro-300 focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-couro-300">Planos</a>
            <a href="#como-funciona" className="transition-colors hover:text-couro-300 focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-couro-300">Como funciona</a>
          </nav>
          <details className="group relative md:hidden">
            <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-full border border-white/15 px-3.5 text-sm font-semibold text-zinc-100 transition-colors hover:border-couro-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-couro-300 [&::-webkit-details-marker]:hidden">
              Menu <ChevronDown className="h-4 w-4 text-couro-300 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <nav aria-label="Navegação principal móvel" className="absolute right-0 top-[calc(100%+0.75rem)] flex w-56 flex-col gap-1 rounded-2xl border border-white/10 bg-chumbo-900 p-2 shadow-2xl shadow-black/40">
              <a href="#recursos" className="rounded-xl px-3 py-3 text-sm text-zinc-200 hover:bg-white/5 hover:text-couro-300">Recursos</a>
              <a href="#planos" className="rounded-xl px-3 py-3 text-sm text-zinc-200 hover:bg-white/5 hover:text-couro-300">Planos</a>
              <a href="#como-funciona" className="rounded-xl px-3 py-3 text-sm text-zinc-200 hover:bg-white/5 hover:text-couro-300">Como funciona</a>
            </nav>
          </details>
          <Link href="/login?area=admin" className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-couro-500/60 px-3.5 text-xs font-bold text-couro-300 transition-colors hover:bg-couro-500 hover:text-chumbo-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-couro-300 sm:gap-2 sm:px-5 sm:text-sm">
            <span className="sm:hidden">Entrar</span><span className="hidden sm:inline">Acessar painel</span> <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </header>

      <main id="conteudo">
        <section aria-labelledby="hero-title" className="relative isolate overflow-hidden border-b border-white/10">
          <Image
            src="/fluxo-real-hero.webp"
            alt="Interior de barbearia com cadeira de atendimento iluminada em tons quentes"
            fill priority sizes="100vw"
            className="-z-20 object-cover object-[66%_center]"
          />
          <div className="absolute inset-0 -z-10 bg-gradient-to-r from-chumbo-950 via-chumbo-950/90 to-chumbo-950/20" aria-hidden="true" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-t from-chumbo-950 via-transparent to-transparent" aria-hidden="true" />
          <div className="mx-auto grid min-h-[640px] max-w-7xl items-center gap-14 px-5 py-20 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:px-10 lg:py-28">
            <div className="max-w-2xl">
              <p className="mb-7 inline-flex items-center gap-2 rounded-full border border-couro-300/35 bg-chumbo-950/70 px-4 py-2 text-xs font-bold uppercase tracking-[0.18em] text-couro-300">
                <Scissors className="h-4 w-4" aria-hidden="true" /> Gestão para negócios de beleza
              </p>
              <h1 id="hero-title" className="font-display text-5xl font-extrabold leading-[1.08] tracking-tight text-white sm:text-6xl lg:text-7xl">
                Seu negócio em <span className="text-couro-300">fluxo</span>, no seu ritmo.
              </h1>
              <p className="mt-7 max-w-xl text-base leading-8 text-zinc-200 sm:text-lg">
                Agenda, clientes e gestão em um só lugar. Mais clareza para acompanhar sua operação e mais tempo para atender bem.
              </p>
              <div className="mt-9 flex flex-wrap gap-3">
                <Link href="/login?area=admin" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-couro-500 px-6 py-3.5 text-sm font-bold text-chumbo-950 shadow-lg shadow-couro-700/20 transition-colors hover:bg-couro-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-chumbo-950">
                  Criar conta <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <a href="#recursos" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/35 bg-chumbo-950/50 px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:border-couro-300 hover:text-couro-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-couro-300">Conhecer recursos</a>
              </div>
              <p className="mt-6 text-sm text-zinc-300">Para barbearias e salões que querem uma rotina mais organizada.</p>
            </div>

            <div aria-label="Prévia ilustrativa de uma agenda de barbearia" className="hidden w-full max-w-sm justify-self-end rounded-2xl border border-white/15 bg-chumbo-900/80 p-5 shadow-2xl shadow-black/60 backdrop-blur-lg lg:block">
              <div className="flex items-start justify-between border-b border-white/10 pb-4">
                <div><p className="text-xs font-bold uppercase tracking-[0.2em] text-couro-300">Sua operação</p><p className="mt-2 font-display text-xl font-bold text-white">Uma agenda mais clara</p></div>
                <CalendarDays className="h-6 w-6 text-couro-300" aria-hidden="true" />
              </div>
              <div className="mt-5 space-y-3" aria-hidden="true">
                {[['09:00', 'Atendimento', 'Confirmado'], ['10:30', 'Novo horário', 'Disponível'], ['14:00', 'Atendimento', 'Confirmado']].map(([hour, label, status]) => (
                  <div key={hour} className="flex items-center gap-3 rounded-xl border border-white/10 bg-chumbo-800/80 p-3">
                    <span className="font-display text-lg font-bold text-couro-300">{hour}</span>
                    <span className="flex-1 text-sm text-zinc-200">{label}</span>
                    <span className="text-[10px] text-zinc-400">{status}</span>
                  </div>
                ))}
              </div>
              <p className="mt-4 text-right text-[10px] text-zinc-400">Visual ilustrativo</p>
            </div>
          </div>
        </section>

        <section id="recursos" aria-labelledby="recursos-title" className="scroll-mt-10 bg-chumbo-900 py-24">
          <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-couro-300">Tudo em fluxo</p>
            <h2 id="recursos-title" className="mt-4 max-w-2xl font-display text-4xl font-extrabold tracking-tight text-white sm:text-5xl">Mais organização, da agenda à operação.</h2>
            <p className="mt-5 max-w-2xl leading-7 text-zinc-400">Um espaço para acompanhar os horários, conhecer seus clientes e manter a rotina da equipe organizada.</p>
            <div className="mt-12 grid gap-5 md:grid-cols-3">
              {[
                { icon: CalendarDays, title: 'Agenda online', description: 'Organize horários e compartilhe o link da sua barbearia para facilitar os agendamentos.' },
                { icon: Users, title: 'Relacionamento com clientes', description: 'Visualize sua base de clientes e prepare atendimentos mais personalizados.' },
                { icon: WalletCards, title: 'Gestão da operação', description: 'Acompanhe informações financeiras e comissões em um só painel.' },
              ].map(({ icon: Icon, title, description }) => (
                <article key={title} className="rounded-2xl border border-white/10 bg-chumbo-800/80 p-7">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-couro-500/15 text-couro-300"><Icon className="h-6 w-6" aria-hidden="true" /></div>
                  <h3 className="mt-7 font-display text-xl font-bold text-white">{title}</h3>
                  <p className="mt-3 text-sm leading-7 text-zinc-400">{description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="planos" aria-labelledby="planos-title" className="scroll-mt-10 bg-chumbo-950 py-24">
          <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-couro-300">Planos Fluxo Real</p>
              <h2 id="planos-title" className="mt-4 font-display text-4xl font-extrabold text-white sm:text-5xl">Um plano para cada fase do seu negócio.</h2>
              <p className="mt-5 leading-7 text-zinc-400">Compare os recursos previstos para os planos mensais Starter, Pro VIP e Empire.</p>
            </div>
            <div className="mt-12 grid gap-5 lg:grid-cols-3">
              {plans.map((plan) => (
                <article key={plan.name} className={`flex flex-col rounded-2xl border p-7 ${plan.featured ? 'border-couro-500 bg-chumbo-800 shadow-xl shadow-couro-900/10' : 'border-white/10 bg-chumbo-900'}`}>
                  <div className="min-h-7">{plan.featured && <span className="inline-flex items-center gap-1.5 rounded-full bg-couro-500/15 px-3 py-1 text-xs font-bold text-couro-300"><Crown className="h-3.5 w-3.5" aria-hidden="true" /> Em destaque</span>}</div>
                  <h3 className="mt-4 font-display text-2xl font-bold text-white">{plan.name}</h3>
                  <p className="mt-3 min-h-[3rem] text-sm leading-6 text-zinc-400">{plan.description}</p>
                  <p className="mt-7 border-b border-white/10 pb-7"><span className="font-display text-4xl font-extrabold text-white">R$ {plan.price}</span><span className="text-zinc-400"> /mês</span></p>
                  <ul className="mt-7 flex-1 space-y-4">
                    {plan.features.map((feature) => <li key={feature} className="flex gap-3 text-sm leading-6 text-zinc-200"><Check className="mt-1 h-4 w-4 shrink-0 text-couro-300" aria-hidden="true" />{feature}</li>)}
                  </ul>
                  <p className="mt-9 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-center text-sm font-semibold text-zinc-400">Contratação em breve</p>
                </article>
              ))}
            </div>
            <p className="mt-7 flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm leading-6 text-zinc-400"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-couro-300" aria-hidden="true" /> Estes valores são uma prévia dos planos. A contratação e a cobrança ainda não estão disponíveis.</p>
          </div>
        </section>

        <section id="como-funciona" aria-labelledby="como-funciona-title" className="scroll-mt-10 border-y border-white/10 bg-chumbo-900 py-24">
          <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-couro-300">Simples de começar</p>
            <h2 id="como-funciona-title" className="mt-4 font-display text-4xl font-extrabold text-white sm:text-5xl">Organize sua operação em três movimentos.</h2>
            <div className="mt-12 grid gap-8 md:grid-cols-3">
              {[
                { number: '01', icon: Users, title: 'Crie sua conta', description: 'Cadastre seu negócio e tenha seu espaço de trabalho.' },
                { number: '02', icon: LayoutDashboard, title: 'Configure sua rotina', description: 'Adicione profissionais, serviços e horários de atendimento.' },
                { number: '03', icon: MapPin, title: 'Compartilhe sua agenda', description: 'Envie o link do seu estabelecimento para os clientes agendarem.' },
              ].map(({ number, icon: Icon, title, description }) => (
                <div key={number} className="border-t border-couro-600/50 pt-6">
                  <div className="flex items-center justify-between"><span className="font-display text-3xl font-bold text-couro-300">{number}</span><Icon className="h-6 w-6 text-couro-300" aria-hidden="true" /></div>
                  <h3 className="mt-6 font-display text-xl font-bold text-white">{title}</h3>
                  <p className="mt-3 max-w-xs text-sm leading-7 text-zinc-400">{description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section aria-labelledby="duvidas-title" className="bg-chumbo-950 py-24">
          <div className="mx-auto grid max-w-7xl gap-10 px-5 sm:px-8 lg:grid-cols-2 lg:px-10">
            <div><p className="text-xs font-bold uppercase tracking-[0.2em] text-couro-300">Dúvidas frequentes</p><h2 id="duvidas-title" className="mt-4 font-display text-4xl font-extrabold text-white">Respostas para começar com clareza.</h2></div>
            <div className="space-y-3">
              {questions.map(({ question, answer }) => (
                <details key={question} className="group rounded-xl border border-white/10 bg-chumbo-900 px-5 py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-couro-300 [&::-webkit-details-marker]:hidden">{question}<ChevronDown className="h-4 w-4 shrink-0 text-couro-300 transition-transform group-open:rotate-180" aria-hidden="true" /></summary>
                  <p className="mt-4 text-sm leading-7 text-zinc-400">{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="border-t border-white/10 bg-gradient-to-r from-chumbo-900 to-couro-900/25 py-20 text-center">
          <div className="mx-auto max-w-2xl px-5"><h2 className="font-display text-4xl font-extrabold text-white sm:text-5xl">Seu negócio pode entrar em fluxo.</h2><p className="mt-5 text-zinc-300">Comece a organizar a rotina do seu negócio no Fluxo Real.</p><Link href="/login?area=admin" className="mt-8 inline-flex min-h-12 items-center gap-2 rounded-xl bg-couro-500 px-6 py-3.5 text-sm font-bold text-chumbo-950 transition-colors hover:bg-couro-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-chumbo-950">Criar conta <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link></div>
        </section>
      </main>

      <footer className="border-t border-white/10 bg-chumbo-950 py-10">
        <div className="mx-auto flex max-w-7xl flex-col gap-7 px-5 sm:px-8 md:flex-row md:items-center md:justify-between lg:px-10">
          <div><FluxoRealLogo className="text-xl" /><p className="mt-3 text-xs text-zinc-500">© {new Date().getFullYear()} Fluxo Real. Gestão para negócios de beleza.</p></div>
          <nav aria-label="Links do rodapé" className="flex flex-wrap gap-6 text-sm text-zinc-400"><a href="#recursos" className="hover:text-couro-300">Recursos</a><a href="#planos" className="hover:text-couro-300">Planos</a><Link href="/login?area=admin" className="hover:text-couro-300">Entrar no painel</Link></nav>
        </div>
      </footer>
    </div>
  );
}

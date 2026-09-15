'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ChevronDown,
  Circle,
  CheckCircle2,
  ArrowRight,
  Rocket,
  X,
  Loader2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  getOnboardingState,
  subscribeOnboarding,
  isOnboardingDismissed,
  dismissOnboarding,
  type OnboardingStep,
} from '@/lib/onboarding-service';

export function OnboardingWidget() {
  const [state, setState] = useState(() => getOnboardingState());
  const [dismissed, setDismissed] = useState(true);
  const [open, setOpen] = useState(true);

  useEffect(() => {
    setDismissed(isOnboardingDismissed());
  }, []);

  useEffect(() => subscribeOnboarding(() => setState(getOnboardingState())), []);

  if (dismissed || state.completed === state.total) return null;

  const pct = Math.round((state.completed / state.total) * 100);

  return (
    <div className="mb-6 overflow-hidden rounded-2xl border border-couro-600/30 bg-gradient-to-br from-chumbo-800 to-chumbo-900 shadow-card animate-fade-in-up">
      {/* Header — click to collapse/expand */}
      <div className="flex items-center gap-3 px-5 py-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-couro-600/20">
          <Rocket className="h-5 w-5 text-couro-300" strokeWidth={1.75} />
        </div>
        <button
          onClick={() => setOpen((v) => !v)}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
          aria-expanded={open}
        >
          <div className="min-w-0 flex-1">
            <p className="font-display text-base font-700 text-white">
              Configuração inicial
            </p>
            <p className="truncate text-xs text-zinc-400">
              {state.completed} de {state.total} etapas concluídas
            </p>
          </div>

          {/* Interactive progress bar */}
          <div className="hidden w-36 items-center gap-2 sm:flex">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-chumbo-700">
              <div
                className="h-full rounded-full bg-gradient-to-r from-couro-500 to-couro-400 transition-all duration-500"
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="text-xs font-bold text-couro-300 tnum">{pct}%</span>
          </div>

          <ChevronDown
            className={cn(
              'h-5 w-5 shrink-0 text-zinc-500 transition-transform duration-200',
              open && 'rotate-180',
            )}
          />
        </button>
        <button
          onClick={() => {
            dismissOnboarding();
            setDismissed(true);
          }}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-chumbo-700 hover:text-zinc-300"
          aria-label="Dispensar guia de configuração"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Steps */}
      {open && (
        <div className="border-t border-chumbo-700/60 px-5 py-4">
          <ol className="space-y-2">
            {state.steps.map((step, idx) => (
              <OnboardingStepRow key={step.id} step={step} index={idx + 1} />
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

function OnboardingStepRow({ step, index }: { step: OnboardingStep; index: number }) {
  return (
    <li
      className={cn(
        'flex items-center gap-3 rounded-xl border px-4 py-3 transition-colors',
        step.done
          ? 'border-emerald-500/20 bg-emerald-500/5'
          : 'border-chumbo-700 bg-chumbo-800/60',
      )}
    >
      <span className="shrink-0">
        {step.done ? (
          <CheckCircle2 className="h-6 w-6 text-emerald-400" strokeWidth={1.75} />
        ) : (
          <Circle className="h-6 w-6 text-zinc-600" strokeWidth={1.5} />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            'text-sm font-semibold leading-snug',
            step.done ? 'text-zinc-500 line-through' : 'text-zinc-100',
          )}
        >
          <span className="mr-1.5 text-xs text-zinc-500 tnum">{index}.</span>
          {step.label}
        </p>
        <p className="truncate text-xs text-zinc-500">{step.description}</p>
      </div>
      {step.done ? (
        <span className="shrink-0 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-400">
          Concluído
        </span>
      ) : (
        <Link
          href={step.href}
          className="flex shrink-0 items-center gap-1.5 rounded-lg bg-couro-600 px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-couro-500"
        >
          {step.cta}
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      )}
    </li>
  );
}

// Loading indicator used by the dashboard while persistence hydrates.
export function OnboardingWidgetFallback() {
  return (
    <div className="mb-6 flex items-center gap-3 rounded-2xl border border-chumbo-700 bg-chumbo-900 px-5 py-4">
      <Loader2 className="h-5 w-5 animate-spin text-zinc-500" />
      <p className="text-sm text-zinc-400">Carregando configuração inicial…</p>
    </div>
  );
}

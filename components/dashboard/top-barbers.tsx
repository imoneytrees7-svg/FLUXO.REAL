'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Scissors, UserPlus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getBarbers, subscribeBarbers } from '@/lib/barber-service';
import type { Barber } from '@/lib/barber-types';
import { getBookingStore, todayIso } from '@/lib/booking-store';

type BarberStat = {
  barber: Barber;
  appointments: number;
  revenue: number;
};

export function TopBarbers() {
  const [barbers, setBarbers] = useState<Barber[] | null>(null);
  const store = getBookingStore();
  const [storeVersion, setStoreVersion] = useState(0);

  useEffect(() => {
    setBarbers([...getBarbers()]);
    return subscribeBarbers(() => setBarbers([...getBarbers()]));
  }, []);

  useEffect(
    () => store.subscribe(() => setStoreVersion((v) => v + 1)),
    [store],
  );

  const stats = useMemo(() => {
    void storeVersion;
    const today = todayIso();
    const byProfessional = new Map<string, { appointments: number; revenue: number }>();
    for (const a of store.getAppointments()) {
      if (a.dateIso !== today || a.status === 'cancelado') continue;
      const entry = byProfessional.get(a.professionalId) ?? { appointments: 0, revenue: 0 };
      entry.appointments += 1;
      entry.revenue += a.price;
      byProfessional.set(a.professionalId, entry);
    }
    return byProfessional;
  }, [store, storeVersion]);

  const rows = useMemo<BarberStat[]>(() => {
    if (!barbers) return [];
    return barbers
      .filter((b) => b.active)
      .map((barber) => ({
        barber,
        appointments: stats.get(barber.id)?.appointments ?? 0,
        revenue: stats.get(barber.id)?.revenue ?? 0,
      }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);
  }, [barbers, stats]);

  const maxRevenue = Math.max(...rows.map((r) => r.revenue), 0);
  const hasActivity = rows.some((r) => r.revenue > 0 || r.appointments > 0);

  return (
    <div className="rounded-2xl border border-chumbo-700 bg-chumbo-800 p-5 shadow-card animate-fade-in-up">
      <div className="mb-4">
        <h3 className="font-display text-xl font-bold text-white">
          Profissionais em Destaque
        </h3>
        <p className="text-sm text-zinc-400">Movimento da agenda — hoje</p>
      </div>

      {barbers !== null && barbers.length === 0 ? (
        <div className="flex flex-col items-center py-10 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-chumbo-900">
            <Scissors className="h-5 w-5 text-zinc-400" strokeWidth={1.75} />
          </div>
          <p className="text-sm font-semibold text-zinc-100">
            Nenhum profissional cadastrado ainda
          </p>
          <p className="mt-1 max-w-[230px] text-xs text-zinc-500">
            Cadastre sua equipe para acompanhar o desempenho de cada profissional.
          </p>
          <Link
            href="/profissionais"
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-couro-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-couro-700"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Adicionar profissional
          </Link>
        </div>
      ) : rows.length === 0 ? (
        <div className="flex flex-col items-center py-10 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-chumbo-900">
            <Scissors className="h-5 w-5 text-zinc-400" strokeWidth={1.75} />
          </div>
          <p className="text-sm font-semibold text-zinc-100">
            Carregando equipe...
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {!hasActivity && (
            <p className="rounded-lg bg-chumbo-900 px-3 py-2 text-xs text-zinc-400">
              Nenhum atendimento registrado hoje — os números aparecem conforme a agenda do dia.
            </p>
          )}
          {rows.map((row, i) => (
            <div key={row.barber.id} className="flex items-center gap-3">
              <span className="w-4 text-sm font-semibold text-zinc-400 tnum">
                {i + 1}
              </span>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-chumbo-900 text-xs font-semibold text-couro-300">
                {row.barber.photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={row.barber.photoUrl}
                    alt={row.barber.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  row.barber.initials
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="truncate text-sm font-medium text-zinc-100">
                    {row.barber.name}
                  </span>
                  <span className="ml-2 text-sm font-semibold text-zinc-100 tnum">
                    R$ {row.revenue.toLocaleString('pt-BR')}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-chumbo-900">
                  <div
                    className={cn(
                      'h-full rounded-full transition-all duration-500',
                      i === 0 ? 'bg-couro-600' : 'bg-couro-300',
                    )}
                    style={{
                      width: maxRevenue > 0 ? `${(row.revenue / maxRevenue) * 100}%` : '0%',
                    }}
                  />
                </div>
                <div className="mt-1 flex items-center justify-between">
                  <span className="text-xs text-zinc-400 tnum">
                    {row.appointments}{' '}
                    {row.appointments === 1 ? 'atendimento' : 'atendimentos'}
                  </span>
                  <span className="text-xs text-zinc-400 tnum">
                    {row.barber.specialty}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

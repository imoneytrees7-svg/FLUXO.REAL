'use client';

import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AdminAppointment } from '@/lib/booking-store';

type MovementChartProps = { appointments: AdminAppointment[] };
type ChartPoint = { hour: string; appointments: number };

function CustomTooltip({ active, payload, label }: {
  active?: boolean;
  payload?: Array<{ value: number }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  const count = payload[0].value;
  return (
    <div className="rounded-xl border border-chumbo-700 bg-chumbo-950 px-3 py-2 shadow-xl">
      <p className="text-xs font-semibold text-zinc-200">{label}</p>
      <p className="mt-1 text-xs text-couro-300">{count} {count === 1 ? 'agendamento' : 'agendamentos'}</p>
    </div>
  );
}

export function MovementChart({ appointments }: MovementChartProps) {
  const data = useMemo<ChartPoint[]>(() => {
    const byHour = new Map<string, number>();
    appointments
      .filter((appointment) => appointment.status !== 'cancelado')
      .forEach((appointment) => {
        const hour = appointment.time.match(/^(\d{1,2})/)?.[1];
        if (!hour) return;
        const key = `${hour.padStart(2, '0')}h`;
        byHour.set(key, (byHour.get(key) ?? 0) + 1);
      });
    return Array.from(byHour.entries())
      .sort(([first], [second]) => first.localeCompare(second))
      .map(([hour, count]) => ({ hour, appointments: count }));
  }, [appointments]);

  return (
    <section className="rounded-2xl border border-chumbo-700 border-t-2 border-t-couro-500 bg-chumbo-800 p-5 shadow-card animate-fade-in-up">
      <div className="mb-5">
        <h2 className="font-display text-xl font-bold text-white">Agendamentos por horário</h2>
        <p className="mt-1 text-sm text-zinc-400">Distribuição dos horários ativos de hoje</p>
      </div>

      {data.length === 0 ? (
        <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-chumbo-700 px-5 text-center">
          <p className="text-sm font-semibold text-zinc-200">Ainda não há horários para exibir</p>
          <p className="mt-2 max-w-sm text-xs leading-5 text-zinc-400">Quando houver agendamentos ativos para hoje, a distribuição aparecerá aqui.</p>
        </div>
      ) : (
        <div className="h-72 w-full" role="img" aria-label={`Gráfico de agendamentos por horário. ${data.map((point) => `${point.hour}: ${point.appointments}`).join('; ')}`}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#44403C" vertical={false} />
              <XAxis dataKey="hour" tick={{ fill: '#A8A29E', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fill: '#A8A29E', fontSize: 12 }} axisLine={false} tickLine={false} width={38} />
              <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
              <Bar dataKey="appointments" name="Agendamentos" fill="#D97706" radius={[5, 5, 0, 0]} maxBarSize={40} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

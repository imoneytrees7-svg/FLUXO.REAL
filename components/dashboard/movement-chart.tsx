'use client';

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

const movementData = [
  { hour: '08h', atendimentos: 4, faturamento: 180 },
  { hour: '09h', atendimentos: 9, faturamento: 420 },
  { hour: '10h', atendimentos: 14, faturamento: 680 },
  { hour: '11h', atendimentos: 18, faturamento: 910 },
  { hour: '12h', atendimentos: 12, faturamento: 540 },
  { hour: '13h', atendimentos: 7, faturamento: 310 },
  { hour: '14h', atendimentos: 11, faturamento: 520 },
  { hour: '15h', atendimentos: 16, faturamento: 780 },
  { hour: '16h', atendimentos: 21, faturamento: 1050 },
  { hour: '17h', atendimentos: 24, faturamento: 1240 },
  { hour: '18h', atendimentos: 28, faturamento: 1520 },
  { hour: '19h', atendimentos: 22, faturamento: 1180 },
  { hour: '20h', atendimentos: 13, faturamento: 640 },
];

type TooltipPayload = {
  name: string;
  value: number;
  color: string;
};

function CustomTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipPayload[];
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-chumbo-700 bg-chumbo-950 px-3 py-2 shadow-lg">
      <p className="text-xs font-semibold text-zinc-300 mb-1">{label}</p>
      {payload.map((entry) => (
        <p
          key={entry.name}
          className="text-xs tnum"
          style={{ color: entry.color }}
        >
          {entry.name === 'faturamento'
            ? `R$ ${entry.value.toLocaleString('pt-BR')}`
            : `${entry.value} atendimentos`}
        </p>
      ))}
    </div>
  );
}

export function MovementChart() {
  return (
    <div className="rounded-2xl bg-white p-5 shadow-card border-t-2 border-couro-600 animate-fade-in-up">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
        <div>
          <h3 className="font-display text-xl font-700 text-chumbo-900">
            Picos de Movimento
          </h3>
          <p className="text-sm text-zinc-500">
            Faturamento e atendimentos por horário — hoje
          </p>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-couro-600" />
            <span className="text-xs text-zinc-500">Faturamento (R$)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-couro-300" />
            <span className="text-xs text-zinc-500">Atendimentos</span>
          </div>
        </div>
      </div>

      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={movementData}
            margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
          >
            <defs>
              <linearGradient id="gradFaturamento" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#D97706" stopOpacity={0.35} />
                <stop offset="100%" stopColor="#D97706" stopOpacity={0.02} />
              </linearGradient>
              <linearGradient id="gradAtendimentos" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FCD34D" stopOpacity={0.3} />
                <stop offset="100%" stopColor="#FCD34D" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid
              strokeDasharray="3 3"
              stroke="#E4E0DC"
              vertical={false}
            />
            <XAxis
              dataKey="hour"
              tick={{ fill: '#78716C', fontSize: 12 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: '#78716C', fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              width={48}
            />
            <Tooltip content={<CustomTooltip />} />
            <Area
              type="monotone"
              dataKey="faturamento"
              name="faturamento"
              stroke="#D97706"
              strokeWidth={2.5}
              fill="url(#gradFaturamento)"
            />
            <Area
              type="monotone"
              dataKey="atendimentos"
              name="atendimentos"
              stroke="#FCD34D"
              strokeWidth={2}
              fill="url(#gradAtendimentos)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

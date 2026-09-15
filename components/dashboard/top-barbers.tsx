import { cn } from '@/lib/utils';

type Barber = {
  name: string;
  initials: string;
  appointments: number;
  revenue: number;
  share: number;
};

const barbers: Barber[] = [
  { name: 'Rafael Almeida', initials: 'RA', appointments: 42, revenue: 2840, share: 92 },
  { name: 'Diego Souza', initials: 'DS', appointments: 36, revenue: 2160, share: 78 },
  { name: 'Marcos Lima', initials: 'ML', appointments: 28, revenue: 1510, share: 61 },
  { name: 'Bruno Rocha', initials: 'BR', appointments: 19, revenue: 980, share: 42 },
];

export function TopBarbers() {
  const maxRevenue = Math.max(...barbers.map((b) => b.revenue));

  return (
    <div className="rounded-2xl bg-white p-5 shadow-card animate-fade-in-up">
      <div className="mb-4">
        <h3 className="font-display text-xl font-700 text-chumbo-900">
          Profissionais em Destaque
        </h3>
        <p className="text-sm text-zinc-500">Faturamento individual — hoje</p>
      </div>

      <div className="space-y-4">
        {barbers.map((barber, i) => (
          <div key={barber.name} className="flex items-center gap-3">
            <span className="w-4 text-sm font-semibold text-zinc-400 tnum">
              {i + 1}
            </span>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-chumbo-900 text-xs font-semibold text-couro-300">
              {barber.initials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between mb-1.5">
                <span className="truncate text-sm font-medium text-chumbo-900">
                  {barber.name}
                </span>
                <span className="text-sm font-semibold text-chumbo-900 tnum ml-2">
                  R$ {barber.revenue.toLocaleString('pt-BR')}
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-zinc-100 overflow-hidden">
                <div
                  className={cn(
                    'h-full rounded-full transition-all duration-500',
                    i === 0 ? 'bg-couro-600' : 'bg-couro-300'
                  )}
                  style={{ width: `${(barber.revenue / maxRevenue) * 100}%` }}
                />
              </div>
              <div className="mt-1 flex items-center justify-between">
                <span className="text-xs text-zinc-400 tnum">
                  {barber.appointments} atendimentos
                </span>
                <span className="text-xs text-zinc-400 tnum">
                  {barber.share}% da meta
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

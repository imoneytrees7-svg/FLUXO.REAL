import { cn } from '@/lib/utils';
import type { LucideIcon } from 'lucide-react';

type MetricCardProps = {
  label: string;
  value: string;
  delta?: { value: string; positive: boolean };
  icon: LucideIcon;
  accent?: boolean;
};

export function MetricCard({
  label,
  value,
  delta,
  icon: Icon,
  accent = false,
}: MetricCardProps) {
  return (
    <div
      className={cn(
        'group relative overflow-hidden rounded-2xl bg-white p-5 shadow-card transition-shadow duration-300 hover:shadow-card-hover animate-fade-in-up',
        accent && 'border-t-2 border-couro-600'
      )}
    >
      <div className="flex items-start justify-between">
        <div className="flex flex-col gap-1">
          <span className="text-sm font-medium text-zinc-500">{label}</span>
          <span className="font-display text-3xl font-700 text-chumbo-900 tnum tracking-tight">
            {value}
          </span>
        </div>
        <div
          className={cn(
            'flex h-10 w-10 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-110',
            accent ? 'bg-couro-600 text-white' : 'bg-chumbo-900 text-couro-300'
          )}
        >
          <Icon className="h-5 w-5" strokeWidth={1.75} />
        </div>
      </div>

      {delta && (
        <div className="mt-4 flex items-center gap-1.5">
          <span
            className={cn(
              'inline-flex items-center rounded-md px-1.5 py-0.5 text-xs font-semibold',
              delta.positive
                ? 'bg-emerald-50 text-emerald-600'
                : 'bg-red-50 text-red-600'
            )}
          >
            {delta.positive ? '+' : ''}
            {delta.value}
          </span>
          <span className="text-xs text-zinc-400">vs. mês anterior</span>
        </div>
      )}
    </div>
  );
}

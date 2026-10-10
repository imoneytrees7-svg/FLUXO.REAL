import { cn } from '@/lib/utils';
import type { LucideIcon } from 'lucide-react';

type MetricCardProps = {
  label: string;
  value: string;
  detail?: string;
  icon: LucideIcon;
  accent?: boolean;
};

export function MetricCard({
  label,
  value,
  detail,
  icon: Icon,
  accent = false,
}: MetricCardProps) {
  return (
    <div
      className={cn(
        'group relative overflow-hidden rounded-2xl border border-chumbo-700 bg-chumbo-800 p-5 shadow-card transition-colors duration-200 hover:border-couro-600/50 animate-fade-in-up',
        accent && 'border-t-2 border-t-couro-500'
      )}
    >
      <div className="flex items-start justify-between">
        <div className="flex flex-col gap-1">
          <span className="text-sm font-medium text-zinc-400">{label}</span>
          <span className="font-display text-3xl font-bold text-white tnum tracking-tight">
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

      {detail && <p className="mt-3 text-xs leading-5 text-zinc-400">{detail}</p>}
    </div>
  );
}

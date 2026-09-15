import { cn } from '@/lib/utils';
import type { LucideIcon } from 'lucide-react';

type LinkSectionProps = {
  title: string;
  description: string;
  icon: LucideIcon;
  children: React.ReactNode;
  accent?: boolean;
};

export function LinkSection({
  title,
  description,
  icon: Icon,
  children,
  accent = false,
}: LinkSectionProps) {
  return (
    <section className="animate-fade-in-up">
      <div className="mb-4 flex items-center gap-3">
        <div
          className={cn(
            'flex h-10 w-10 items-center justify-center rounded-xl',
            accent
              ? 'bg-couro-600 text-chumbo-950'
              : 'bg-chumbo-900 text-couro-300',
          )}
        >
          <Icon className="h-5 w-5" strokeWidth={1.75} />
        </div>
        <div>
          <h2 className="font-display text-xl font-700 text-white tracking-tight">
            {title}
          </h2>
          <p className="text-sm text-zinc-400">{description}</p>
        </div>
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

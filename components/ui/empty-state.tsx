'use client';

import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  tone?: 'dark' | 'light';
  className?: string;
};

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  tone = 'dark',
  className,
}: EmptyStateProps) {
  return (
    <div
      className={
        className ??
        (tone === 'dark'
          ? 'flex flex-col items-center justify-center rounded-2xl border border-dashed border-chumbo-700 bg-chumbo-900/50 px-6 py-14 text-center'
          : 'flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-200 bg-zinc-50 px-6 py-14 text-center')
      }
    >
      <div
        className={
          tone === 'dark'
            ? 'mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-couro-600/15'
            : 'mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-couro-600/10'
        }
      >
        <Icon
          className={tone === 'dark' ? 'h-7 w-7 text-couro-300' : 'h-7 w-7 text-couro-600'}
          strokeWidth={1.5}
        />
      </div>
      <p
        className={
          tone === 'dark'
            ? 'font-display text-base font-700 text-zinc-100'
            : 'font-display text-base font-700 text-chumbo-900'
        }
      >
        {title}
      </p>
      {description && (
        <p
          className={
            tone === 'dark'
              ? 'mt-1.5 max-w-sm text-sm leading-relaxed text-zinc-400'
              : 'mt-1.5 max-w-sm text-sm leading-relaxed text-zinc-500'
          }
        >
          {description}
        </p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

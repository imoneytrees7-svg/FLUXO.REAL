'use client';

import { useCallback, useEffect, useState } from 'react';
import { UserCheck, UserX, Loader2, ShieldQuestion } from 'lucide-react';
import {
  listPendingProfiles,
  approveProfile,
  type PendingProfile,
} from '@/lib/auth-service';

// Owner-only: shows pending owner/staff accounts awaiting approval and lets
// the shop owner approve them. Hidden entirely when the list is empty.
export function ApprovalsWidget() {
  const [pending, setPending] = useState<PendingProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [actingId, setActingId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const list = await listPendingProfiles();
    setPending(list);
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 15000);
    return () => clearInterval(timer);
  }, [refresh]);

  const handleApprove = async (profile: PendingProfile) => {
    setActingId(profile.id);
    try {
      await approveProfile(profile.id);
      setPending((p) => p.filter((x) => x.id !== profile.id));
    } finally {
      setActingId(null);
    }
  };

  if (loading) return null;
  if (pending.length === 0) return null;

  return (
    <div className="mb-4 overflow-hidden rounded-2xl border border-couro-600/30 bg-gradient-to-br from-chumbo-800 to-chumbo-900 shadow-card">
      <div className="flex items-center gap-3 px-5 py-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-couro-600/20">
          <ShieldQuestion className="h-5 w-5 text-couro-300" strokeWidth={1.75} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-display text-base font-700 text-white">
            Aprovações pendentes
          </p>
          <p className="text-xs text-zinc-400">
            {pending.length === 1
              ? '1 pessoa aguarda sua liberação para acessar o painel.'
              : `${pending.length} pessoas aguardam sua liberação para acessar o painel.`}
          </p>
        </div>
      </div>
      <div className="border-t border-chumbo-700/60 px-5 py-3">
        <ul className="space-y-2">
          {pending.map((p) => (
            <li
              key={p.id}
              className="flex flex-col gap-2 rounded-xl border border-chumbo-700 bg-chumbo-800/60 px-4 py-3 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-zinc-100">
                  {p.fullName}
                  <span className="ml-2 rounded-md bg-chumbo-700 px-1.5 py-0.5 text-[10px] font-bold uppercase text-zinc-400">
                    {p.role === 'owner' ? 'Proprietário' : 'Equipe'}
                  </span>
                </p>
                <p className="truncate text-xs text-zinc-500">{p.email}</p>
              </div>
              <div className="flex shrink-0 gap-2">
                <button
                  onClick={() => void handleApprove(p)}
                  disabled={actingId === p.id}
                  className="flex items-center gap-1.5 rounded-lg bg-couro-600 px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-couro-500 disabled:opacity-60"
                >
                  {actingId === p.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <UserCheck className="h-3.5 w-3.5" />
                  )}
                  Aprovar
                </button>
                <span className="flex items-center gap-1.5 rounded-lg border border-chumbo-700 px-3 py-2 text-xs font-medium text-zinc-500">
                  <UserX className="h-3.5 w-3.5" />
                  Recusar: peça para não usar o convite
                </span>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

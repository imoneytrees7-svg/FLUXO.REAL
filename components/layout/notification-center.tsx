'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, CalendarClock, Check, Loader2 } from 'lucide-react';
import { notifyInfo } from '@/lib/notify';
import { cn } from '@/lib/utils';

type ShopNotification = {
  id: string;
  booking_id: string | null;
  type: 'booking_created';
  title: string;
  body: string;
  read_at: string | null;
  created_at: string;
};

export function NotificationCenter() {
  const router = useRouter();
  const [items, setItems] = useState<ShopNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const initialized = useRef(false);
  const previousIds = useRef(new Set<string>());

  const refresh = useCallback(async () => {
    try {
      const response = await fetch('/api/notifications', { cache: 'no-store' });
      if (!response.ok) return;
      const result = await response.json() as { notifications?: ShopNotification[]; unreadCount?: number };
      const next = result.notifications ?? [];
      if (initialized.current) {
        for (const item of next) {
          if (!previousIds.current.has(item.id) && item.type === 'booking_created') {
            notifyInfo(item.title, item.body);
          }
        }
      }
      previousIds.current = new Set(next.map((item) => item.id));
      initialized.current = true;
      setItems(next);
      setUnreadCount(result.unreadCount ?? 0);
    } catch {
      // Keep the last notification state when the network is temporarily unavailable.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const interval = window.setInterval(() => void refresh(), 15_000);
    return () => window.clearInterval(interval);
  }, [refresh]);

  const markRead = async (id?: string) => {
    const response = await fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(id ? { id } : { all: true }),
    });
    if (!response.ok) return false;
    if (id) {
      setItems((current) => current.map((item) => item.id === id ? { ...item, read_at: new Date().toISOString() } : item));
      setUnreadCount((count) => Math.max(0, count - 1));
    } else {
      setItems((current) => current.map((item) => ({ ...item, read_at: item.read_at ?? new Date().toISOString() })));
      setUnreadCount(0);
    }
    return true;
  };

  const openAppointment = async (item: ShopNotification) => {
    if (!item.read_at) await markRead(item.id);
    setOpen(false);
    router.push('/agenda');
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={unreadCount ? `Notificações, ${unreadCount} não lidas` : 'Notificações'}
        aria-expanded={open}
        className="relative flex h-9 w-9 items-center justify-center rounded-lg text-zinc-300 transition-colors hover:bg-chumbo-800"
      >
        <Bell className="h-5 w-5" strokeWidth={1.75} />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex min-h-4 min-w-4 items-center justify-center rounded-full bg-couro-500 px-1 text-[9px] font-bold text-white ring-2 ring-chumbo-900">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-chumbo-700 bg-chumbo-800 shadow-xl">
          <div className="flex items-center justify-between border-b border-chumbo-700 px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-white">Notificações</p>
              <p className="text-[11px] text-zinc-400">Agendamentos desta empresa</p>
            </div>
            {unreadCount > 0 && (
              <button type="button" onClick={() => void markRead()} className="text-xs font-medium text-couro-300 hover:text-couro-200">
                Marcar todas como lidas
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto">
            {loading ? (
              <div className="flex items-center justify-center gap-2 px-4 py-8 text-sm text-zinc-400">
                <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
              </div>
            ) : items.length === 0 ? (
              <div className="px-5 py-8 text-center">
                <CalendarClock className="mx-auto mb-2 h-6 w-6 text-zinc-500" />
                <p className="text-sm font-medium text-zinc-300">Nenhum agendamento novo</p>
                <p className="mt-1 text-xs text-zinc-500">Os próximos aparecerão aqui.</p>
              </div>
            ) : items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => void openAppointment(item)}
                className={cn('flex w-full gap-3 border-b border-chumbo-700/70 px-4 py-3 text-left transition-colors hover:bg-chumbo-700/70', !item.read_at && 'bg-couro-600/5')}
              >
                <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', item.read_at ? 'bg-zinc-600' : 'bg-couro-400')} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-zinc-100">{item.title}</span>
                    {item.read_at && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />}
                  </span>
                  <span className="mt-0.5 block text-xs leading-5 text-zinc-300">{item.body}</span>
                  <span className="mt-1 block text-[10px] text-zinc-500">
                    {new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(item.created_at))}
                  </span>
                </span>
              </button>
            ))}
          </div>
          <button type="button" onClick={() => { setOpen(false); router.push('/agenda'); }} className="w-full px-4 py-3 text-center text-xs font-semibold text-couro-300 hover:bg-chumbo-700">
            Abrir agenda
          </button>
        </div>
      )}
    </div>
  );
}

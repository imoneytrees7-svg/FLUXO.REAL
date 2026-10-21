'use client';

import { OwnerGate } from '@/components/auth/owner-gate';
import { useEffect, useMemo, useState } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { ServiceCard } from '@/components/services/service-card';
import { ServiceDialog } from '@/components/services/service-dialog';
import { ServiceFormDialog } from '@/components/services/service-form-dialog';
import {
  getServices,
  subscribeServices,
  upsertService,
  setServiceActive,
  deleteService,
} from '@/lib/service-store';
import type { BarberService, ServiceFormValues } from '@/lib/service-types';
import { EmptyState } from '@/components/ui/empty-state';
import { notifySuccess, notifyError } from '@/lib/notify';
import { TableRowsSkeleton } from '@/components/ui/skeletons';
import { Scissors, Plus, Search, Pencil, Trash2, Percent, Eye, EyeOff, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { deleteServiceCover } from '@/lib/service-media';

type FormTarget = { mode: 'new' } | { mode: 'edit'; service: BarberService };

export default function ServicosPage() {
  const [items, setItems] = useState<BarberService[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [selected, setSelected] = useState<BarberService | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [formTarget, setFormTarget] = useState<FormTarget | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const unsubscribe = subscribeServices(() => {
      setItems([...getServices()]);
      setLoading(false);
    });
    setItems([...getServices()]);
    const t = setTimeout(() => setLoading(false), 2500);
    return () => {
      unsubscribe();
      clearTimeout(t);
    };
  }, []);

  const filtered = useMemo(
    () =>
      items.filter(
        (s) =>
          s.title.toLowerCase().includes(query.toLowerCase()) ||
          s.category.toLowerCase().includes(query.toLowerCase()),
      ),
    [items, query],
  );

  const handleSave = async (values: ServiceFormValues) => {
    const isEdit = formTarget?.mode === 'edit';
    try {
      await upsertService({
        ...values,
        id: isEdit ? formTarget.service.id : undefined,
      });
      if (isEdit && formTarget.service.image !== values.image) {
        void deleteServiceCover(formTarget.service.image);
      }
      const visibilityMessage = !values.active
        ? 'O serviço está inativo e não pode receber agendamentos.'
        : values.onlineBookingEnabled
          ? 'O serviço está disponível no link público e no painel.'
          : 'O serviço ficou disponível para agendamentos internos e oculto do link público.';
      notifySuccess(
        isEdit ? 'Serviço atualizado!' : 'Serviço cadastrado!',
        `${values.title}: ${visibilityMessage}`,
      );
    } catch (error) {
      notifyError('Erro ao salvar serviço', error instanceof Error ? error.message : 'Verifique os dados e tente novamente.');
      throw error;
    }
  };

  const handleToggleActive = async (service: BarberService) => {
    try {
      await setServiceActive(service.id, !service.active);
      notifySuccess(!service.active ? 'Serviço desativado.' : 'Serviço ativado!');
    } catch (error) {
      notifyError('Erro ao alterar serviço', error instanceof Error ? error.message : 'Tente novamente.');
    }
  };

  const handleDelete = async (service: BarberService) => {
    if (!confirm(`Excluir "${service.title}"? Esta ação não pode ser desfeita.`)) return;
    setDeletingId(service.id);
    try {
      await deleteService(service.id);
      void deleteServiceCover(service.image);
      notifySuccess('Serviço removido com sucesso.', `${service.title} não faz parte mais do catálogo.`);
    } catch (error) {
      notifyError('Erro ao remover serviço', error instanceof Error ? error.message : 'Tente novamente em instantes.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <OwnerGate>
    <AppShell>
      {/* Header */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-sm text-zinc-400 mb-1">
            <Scissors className="h-4 w-4" strokeWidth={1.75} />
            <span>Gestão da Barbearia</span>
          </div>
          <h1 className="font-display text-3xl font-800 text-white tracking-tight">
            Serviços & Preços
          </h1>
          <p className="mt-1 text-sm text-zinc-400 max-w-md">
            Cadastre serviços, defina preços e a comissão do barbeiro. Serviços
            ativos aparecem na vitrine de agendamento.
          </p>
        </div>
        <button
          onClick={() => setFormTarget({ mode: 'new' })}
          className="inline-flex items-center gap-1.5 rounded-lg bg-couro-600 px-4 py-2.5 text-sm font-semibold text-chumbo-950 transition-colors hover:bg-couro-500 shrink-0"
        >
          <Plus className="h-4 w-4" strokeWidth={2.5} />
          Novo Serviço
        </button>
      </div>

      {/* Search */}
      <div className="mb-5 relative max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar serviço ou categoria..."
          className="w-full rounded-lg border border-chumbo-700 bg-chumbo-800 py-2.5 pl-9 pr-3 text-sm text-zinc-200 placeholder:text-zinc-500 outline-none transition-colors focus:border-couro-500 focus:ring-1 focus:ring-couro-500"
        />
      </div>

      {/* Grid */}
      {loading ? (
        <div className="rounded-2xl bg-white p-5 shadow-card">
          <TableRowsSkeleton rows={4} cols={4} />
        </div>
      ) : filtered.length > 0 ? (
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((service) => (
            <div key={service.id} className="relative group/card">
              <ServiceCard service={service} onClick={() => { setSelected(service); setDetailOpen(true); }} />
              {/* Commission badge */}
              <span className="absolute bottom-[4.25rem] left-3 z-10 flex items-center gap-1 rounded-full bg-chumbo-950/80 px-2 py-0.5 text-[10px] font-semibold text-couro-300 backdrop-blur-sm tnum">
                <Percent className="h-2.5 w-2.5" />
                {service.commissionPct}% comissão
              </span>
              {/* Active toggle chip */}
              <button
                onClick={() => { void handleToggleActive(service); }}
                className={cn(
                  'absolute top-3 right-3 z-10 flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-semibold backdrop-blur-sm transition-colors',
                  service.active
                    ? 'bg-emerald-500/90 text-white hover:bg-emerald-500'
                    : 'bg-chumbo-950/80 text-zinc-400 hover:bg-chumbo-950',
                )}
                aria-label={service.active ? 'Desativar serviço' : 'Ativar serviço'}
              >
                {service.active ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                {service.active ? 'Ativo' : 'Inativo'}
              </button>
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Scissors}
          title="Sua barbearia ainda não possui serviços cadastrados."
          description="Cadastre o primeiro serviço para que seus clientes possam agendar pelo link público."
          action={
            <button
              onClick={() => setFormTarget({ mode: 'new' })}
              className="inline-flex items-center gap-2 rounded-lg bg-couro-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-couro-500"
            >
              <Plus className="h-4 w-4" strokeWidth={2.5} />
              Cadastrar Primeiro Serviço
            </button>
          }
        />
      ) : (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <Scissors className="h-10 w-10 text-zinc-600 mb-3" strokeWidth={1.5} />
          <p className="text-sm text-zinc-400">
            Nenhum serviço encontrado para &ldquo;{query}&rdquo;.
          </p>
        </div>
      )}

      {/* Admin actions bar under each card handled via detail dialog; quick edit below */}
      <div className="mt-8 grid gap-2">
        {filtered.map((service) => (
          <div
            key={service.id}
            className="flex items-center gap-3 rounded-xl border border-chumbo-700 bg-chumbo-900 px-4 py-3"
          >
            <img src={service.image} alt="" className="h-10 w-10 rounded-lg object-cover" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-zinc-100">{service.title}</p>
              <p className="text-[11px] text-zinc-500 tnum">
                {service.duration} • R$ {service.price} • {service.commissionPct}% comissão (R$ {Math.round((service.price * service.commissionPct) / 100)},00)
                {service.active && !service.onlineBookingEnabled && <span className="ml-1 font-semibold text-amber-400">• Somente interno</span>}
              </p>
            </div>
            <button
              onClick={() => setFormTarget({ mode: 'edit', service })}
              className="flex items-center gap-1.5 rounded-lg bg-couro-600/15 px-3 py-2 text-xs font-semibold text-couro-300 transition-colors hover:bg-couro-600/25"
            >
              <Pencil className="h-3.5 w-3.5" />
              Editar
            </button>
            <button
              onClick={() => {
                void handleDelete(service);
              }}
              disabled={deletingId === service.id}
              className="flex items-center gap-1.5 rounded-lg bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-400 transition-colors hover:bg-red-500/20 disabled:opacity-60"
            >
              {deletingId === service.id ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
              Excluir
            </button>
          </div>
        ))}
      </div>

      <ServiceDialog
        service={selected}
        open={detailOpen}
        onOpenChange={setDetailOpen}
      />

      <ServiceFormDialog
        open={formTarget !== null}
        service={formTarget?.mode === 'edit' ? formTarget.service : null}
        onOpenChange={(open) => {
          if (!open) setFormTarget(null);
        }}
        onSave={handleSave}
      />
    </AppShell>
    </OwnerGate>
  );
}

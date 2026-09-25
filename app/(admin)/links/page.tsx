'use client';

import { OwnerGate } from '@/components/auth/owner-gate';
import { useState, useCallback, useEffect } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { LinkSection } from '@/components/links/link-section';
import { LinkManagerCard, PublicLinkCard } from '@/components/links/link-manager-card';
import { VipShopLinkCard } from '@/components/links/vip-shop-link-card';
import { DEFAULT_WHATSAPP_MESSAGE } from '@/lib/booking-data';
import { DEFAULT_SHOP_SLUG } from '@/lib/link-service';
import { getShopSettings, subscribeShopSettings } from '@/lib/settings-service';
import { setProfessionalLock, renameProfessional } from '@/lib/booking-service';
import { getBarbers, subscribeBarbers } from '@/lib/barber-service';
import { Globe, Users, MessageSquare, Info, Crown } from 'lucide-react';
import type { BillingState } from '@/lib/billing-plans';

export default function LinksPage() {
  const [whatsappMessage, setWhatsappMessage] = useState(
    DEFAULT_WHATSAPP_MESSAGE,
  );
  const [shopSlug, setShopSlug] = useState(getShopSettings().slug || DEFAULT_SHOP_SLUG);
  const [vipEnabled, setVipEnabled] = useState(false);

  useEffect(() => {
    let active = true;
    void fetch('/api/billing/status', { cache: 'no-store' }).then(async response => {
      if (!response.ok || !active) return;
      const state = await response.json() as BillingState;
      if (active) setVipEnabled(!state.required || state.plan === 'pro' || state.plan === 'empire');
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    return subscribeShopSettings(() =>
      setShopSlug(getShopSettings().slug || DEFAULT_SHOP_SLUG),
    );
  }, []);

  const [teamBarbers, setTeamBarbers] = useState(() => [...getBarbers()]);

  useEffect(() => {
    const unsubscribe = subscribeBarbers(() => setTeamBarbers([...getBarbers()]));
    setTeamBarbers([...getBarbers()]);
    return unsubscribe;
  }, []);

  const handleToggleLock = useCallback(
    (professionalId: string, locked: boolean) => {
      setProfessionalLock(professionalId, locked);
    },
    [],
  );

  const handleRename = useCallback(
    (professionalId: string, newName: string) => {
      renameProfessional(professionalId, newName);
    },
    [],
  );

  const barbersWithLock = teamBarbers.map((b) => ({ ...b }));

  return (
    <OwnerGate>
    <AppShell>
      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center gap-2 text-sm text-zinc-400 mb-1">
          <Users className="h-4 w-4" strokeWidth={1.75} />
          <span>Gestão de Acessos e Roteamento</span>
        </div>
        <h1 className="font-display text-3xl font-800 text-white tracking-tight">
          Links de Agendamento
        </h1>
        <p className="mt-1 text-sm text-zinc-400 max-w-md">
          O Link Universal é o padrão ativo do sistema. Os links VIP estão disponíveis no Pro VIP e Empire.
        </p>
      </div>

      {/* Info banner */}
      {vipEnabled && <div className="mb-6 flex items-start gap-3 rounded-xl border border-couro-600/20 bg-couro-600/5 p-4 animate-fade-in-up">
        <Info className="h-5 w-5 shrink-0 text-couro-300 mt-0.5" strokeWidth={1.75} />
        <div className="text-sm text-zinc-300 leading-relaxed">
          <p className="font-semibold text-couro-300 mb-1">Como funciona</p>
          <p>
            O Link Universal é o link público da barbearia, ideal para redes
            sociais. Quando você ativa a chave "Trancar Agenda" de um
            profissional, ele desaparece do link público e passa a atender
            apenas via Link VIP, compartilhado diretamente com seus clientes fixos.
          </p>
        </div>
      </div>}

      {/* WhatsApp message editor */}
      {vipEnabled && <div className="mb-6 rounded-2xl border border-chumbo-700 bg-chumbo-900 p-5 animate-fade-in-up">
        <div className="mb-3 flex items-center gap-2">
          <MessageSquare className="h-5 w-5 text-couro-300" strokeWidth={1.75} />
          <h2 className="font-display text-lg font-700 text-white">
            Mensagem do WhatsApp (Link VIP)
          </h2>
        </div>
        <p className="mb-3 text-xs text-zinc-500">
          Esta mensagem acompanha cada link VIP compartilhado via WhatsApp,
          aplicando gatilhos de exclusividade e autoridade.
        </p>
        <textarea
          value={whatsappMessage}
          onChange={(e) => setWhatsappMessage(e.target.value)}
          rows={3}
          className="w-full rounded-lg border border-chumbo-700 bg-chumbo-950 px-3 py-2.5 text-sm text-zinc-200 outline-none transition-colors focus:border-couro-500 focus:ring-1 focus:ring-couro-500 resize-none"
        />
      </div>}

      {/* Public link section */}
      <div className="mb-6">
        <LinkSection
          title="Link Universal (Padrão)"
          description="Link público ativo por padrão — use na bio do Instagram e Google."
          icon={Globe}
          accent
        >
          <PublicLinkCard slug={shopSlug} whatsappMessage={whatsappMessage} />
        </LinkSection>
      </div>

      {/* Shop-wide VIP link */}
      {vipEnabled && <div className="mb-8">
        <LinkSection
          title="Criar link para Clientes VIPs"
          description="Um único link exclusivo que destrava a agenda inteira da barbearia."
          icon={Crown}
          accent
        >
          <VipShopLinkCard slug={shopSlug} whatsappMessage={whatsappMessage} />
        </LinkSection>
      </div>}

      {/* VIP links section */}
      {vipEnabled ? <div>
        <LinkSection
          title="Configuração VIP por Profissional"
          description="Clique no nome para editar. Ative a chave para trancar a agenda e revelar o Link VIP individual."
          icon={Users}
        >
          {barbersWithLock.map((barber) => (
            <LinkManagerCard
              key={barber.id}
              barber={barber}
              slug={shopSlug}
              whatsappMessage={whatsappMessage}
              onToggleLock={handleToggleLock}
              onRename={handleRename}
            />
          ))}
        </LinkSection>
      </div> : <p className="rounded-xl border border-chumbo-700 bg-chumbo-900 p-5 text-sm text-zinc-300">Links VIP e clientes fixos estão disponíveis no <a href="/plano" className="font-semibold text-couro-300 underline">Pro VIP e Empire</a>.</p>}
    </AppShell>
    </OwnerGate>
  );
}

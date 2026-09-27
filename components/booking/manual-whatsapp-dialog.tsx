'use client';

import { useState } from 'react';
import { MessageCircle, X } from 'lucide-react';
import { bookingWhatsAppMessage, whatsappRecipient } from '@/lib/booking-whatsapp-web';
import { todayIso } from '@/lib/booking-store';
import type { ShopSettings } from '@/lib/settings-types';

type Props = { open: boolean; onClose: () => void; shop: ShopSettings };

export function ManualWhatsAppDialog({ open, onClose, shop }: Props) {
  const [client, setClient] = useState('');
  const [phone, setPhone] = useState('');
  const [service, setService] = useState('');
  const [dateIso, setDateIso] = useState(todayIso);
  const [time, setTime] = useState('');
  const [professional, setProfessional] = useState('');
  const [customMessage, setCustomMessage] = useState<string | null>(null);

  if (!open) return null;

  const recipient = whatsappRecipient(phone);
  const rendered = bookingWhatsAppMessage(shop.whatsappMessageTemplate, {
    client: client.trim() || 'Cliente', service: service.trim() || 'Serviço',
    dateIso, time: time || '00:00', professional: professional.trim() || 'a definir',
  }, shop);
  const message = customMessage ?? rendered;
  const ready = Boolean(recipient && client.trim() && service.trim() && dateIso && time && message.trim());
  const link = ready
    ? `https://web.whatsapp.com/send?phone=${recipient}&text=${encodeURIComponent(message)}`
    : undefined;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <div role="dialog" aria-modal="true" aria-labelledby="manual-whatsapp-title" className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-xl sm:p-6">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="manual-whatsapp-title" className="font-display text-xl font-bold text-chumbo-900">Mensagem manual pelo WhatsApp</h2>
          <button type="button" onClick={onClose} aria-label="Fechar" className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100"><X className="h-5 w-5" /></button>
        </div>
        <p className="mb-5 text-sm text-zinc-600">Preencha os dados do atendimento. O WhatsApp Web abre com a mensagem pronta; confira e toque em Enviar.</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-sm text-zinc-700">Nome do cliente *
            <input required value={client} onChange={(event) => setClient(event.target.value)} className="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-chumbo-900" />
          </label>
          <label className="text-sm text-zinc-700">WhatsApp do cliente com DDD *
            <input required type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="(11) 99999-9999" className="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-chumbo-900" />
          </label>
          <label className="text-sm text-zinc-700">Serviço *
            <input required value={service} onChange={(event) => setService(event.target.value)} placeholder="Corte" className="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-chumbo-900" />
          </label>
          <label className="text-sm text-zinc-700">Profissional
            <input value={professional} onChange={(event) => setProfessional(event.target.value)} className="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-chumbo-900" />
          </label>
          <label className="text-sm text-zinc-700">Data *
            <input required type="date" value={dateIso} onChange={(event) => setDateIso(event.target.value)} className="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-chumbo-900" />
          </label>
          <label className="text-sm text-zinc-700">Horário *
            <input required type="time" value={time} onChange={(event) => setTime(event.target.value)} className="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-chumbo-900" />
          </label>
        </div>
        <label className="mt-4 block text-sm text-zinc-700">Mensagem (pode editar antes do envio)
          <textarea rows={5} maxLength={1500} value={message} onChange={(event) => setCustomMessage(event.target.value)} className="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-chumbo-900" />
        </label>
        {customMessage !== null && <button type="button" onClick={() => setCustomMessage(null)} className="text-xs font-medium text-couro-700 underline">Restaurar modelo da barbearia</button>}
        {phone && !recipient && <p className="mt-2 text-xs text-red-600">Informe um número brasileiro válido com DDD.</p>}
        <div className="mt-5 flex items-center justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm text-zinc-600">Cancelar</button>
          <a href={link} target="_blank" rel="noopener noreferrer" aria-disabled={!ready}
            onClick={(event) => { if (!ready) event.preventDefault(); }}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white ${ready ? 'bg-emerald-600 hover:bg-emerald-700' : 'cursor-not-allowed bg-zinc-400'}`}>
            <MessageCircle className="h-4 w-4" /> Abrir WhatsApp Web
          </a>
        </div>
      </div>
    </div>
  );
}

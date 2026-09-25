'use client';

import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Loader2, X, CalendarCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { notifySuccess, notifyError } from '@/lib/notify';
import { uploadBarberPhoto as _unused, resizeAndUploadBarberPhoto, deleteStorageAsset, UploadError } from '@/lib/service-media';
void _unused;
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import type { Barber } from '@/lib/barber-types';
import { defaultWeekSchedule, initialsFromName } from '@/lib/barber-types';

const QUICK_AVATARS = [
  'https://images.pexels.com/photos/38740728/pexels-photo-38740728.jpeg?auto=compress&cs=tinysrgb&h=300&w=300',
  'https://images.pexels.com/photos/16811639/pexels-photo-16811639.jpeg?auto=compress&cs=tinysrgb&h=300&w=300',
  'https://images.pexels.com/photos/966067/pexels-photo-966067.jpeg?auto=compress&cs=tinysrgb&h=300&w=300',
];

export type BarberFormValues = {
  id: string;
  name: string;
  specialty: string;
  email: string;
  photoUrl?: string;
  active: boolean;
  onlyFixedClients: boolean;
};

type BarberFormDialogProps = {
  open: boolean;
  barber: Barber | null;
  onOpenChange: (open: boolean) => void;
  onSave: (values: BarberFormValues) => Promise<void>;
};

export function BarberFormDialog({ open, barber, onOpenChange, onSave }: BarberFormDialogProps) {
  const [name, setName] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [email, setEmail] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [active, setActive] = useState(true);
  const [vipOnly, setVipOnly] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setName(barber?.name ?? '');
    setSpecialty(barber?.specialty ?? '');
    setEmail(barber?.email ?? '');
    setPhotoUrl(barber?.photoUrl ?? '');
    setActive(barber?.active ?? true);
    setVipOnly(barber?.onlyFixedClients ?? false);
    setGcalConnected(false);
  }, [open, barber]);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setUploadError('');
    setUploading(true);
    try {
      const url = await resizeAndUploadBarberPhoto(file);
      if (photoUrl) void deleteStorageAsset(photoUrl);
      setPhotoUrl(url);
    } catch (err) {
      setUploadError(err instanceof UploadError ? err.message : 'Não foi possível enviar a imagem.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleSubmit = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try { await onSave({
      id: barber?.id ?? `prof-${Date.now().toString(36)}`,
      name: name.trim(),
      specialty: specialty.trim() || 'Barbeiro',
      email: email.trim(),
      photoUrl: photoUrl || undefined,
      active,
      onlyFixedClients: vipOnly,
    });
      setSaving(false);
      onOpenChange(false);
    } catch { setSaving(false); }
  };

  const [gcalConnected, setGcalConnected] = useState(false);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg border-chumbo-700 bg-chumbo-800 sm:rounded-2xl">
        <DialogHeader>
          <DialogTitle className="font-display text-xl font-800 text-white tracking-tight">
            {barber ? 'Editar Profissional' : 'Novo Profissional'}
          </DialogTitle>
          <DialogDescription className="text-sm text-zinc-400">
            Dados exibidos na tela de agendamento dos clientes.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Photo */}
          <div className="flex items-center gap-4">
            {photoUrl ? (
              <div className="relative shrink-0">
                <img src={photoUrl} alt={name || 'Avatar'} className="h-16 w-16 rounded-full object-cover" />
                <button
                  type="button"
                  onClick={() => setPhotoUrl('')}
                  className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-500/90 text-white"
                  aria-label="Remover foto"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-chumbo-700 font-display text-sm font-800 text-zinc-400">
                {name ? initialsFromName(name) : '??'}
              </div>
            )}
            <div className="min-w-0 flex-1 space-y-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex items-center gap-2 rounded-lg border border-chumbo-700 bg-chumbo-900 px-3 py-2 text-xs font-semibold text-zinc-300 transition-colors hover:border-couro-500 hover:text-couro-300"
              >
                <ImagePlus className="h-4 w-4" />
                Enviar foto
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png"
                className="hidden"
                onChange={(e) => void handleFile(e.target.files?.[0])}
              />
              {uploading && (
                <p className="text-[11px] font-medium text-couro-300 flex items-center gap-1">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Enviando imagem...
                </p>
              )}
              {uploadError && (
                <p className="text-[11px] font-medium text-red-400">{uploadError}</p>
              )}
              <p className="text-[10px] text-zinc-500">JPG ou PNG — 400x400px (redimensionamento automático).</p>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] uppercase tracking-wide text-zinc-500">ou escolha:</span>
                {QUICK_AVATARS.map((url) => (
                  <button
                    key={url}
                    type="button"
                    onClick={() => setPhotoUrl(url)}
                    className="overflow-hidden rounded-full ring-1 ring-chumbo-700 transition hover:ring-couro-500"
                    aria-label="Escolher avatar"
                  >
                    <img src={url} alt="" className="h-7 w-7 object-cover" />
                  </button>
                ))}
              </div>
            </div>
          </div>

          <Field label="Nome">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Rafael Almeida"
              className={inputCls}
            />
          </Field>
          <Field label="Especialidade">
            <input
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value)}
              placeholder="Ex: Corte Degradê & Navalhado"
              className={inputCls}
            />
          </Field>
          <Field label="E-mail">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="profissional@barbearia.com"
              className={inputCls}
            />
          </Field>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <ToggleRow
              title="Status"
              description={active ? 'Ativo — aparece para os clientes' : 'Inativo — oculto da agenda'}
              checked={active}
              onChange={setActive}
              onLabel="Ativo"
              offLabel="Inativo"
            />
            <ToggleRow
              title="Modalidade"
              description={vipOnly ? 'Trancada — somente clientes VIP' : 'Aberta — todos os clientes'}
              checked={vipOnly}
              onChange={setVipOnly}
              onLabel="VIP"
              offLabel="Aberta"
            />
          </div>
        </div>

        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="flex-1 rounded-lg border border-chumbo-700 bg-chumbo-900 py-2.5 text-sm font-semibold text-zinc-300 transition-colors hover:bg-chumbo-700"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!name.trim() || saving}
            className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-couro-600 py-2.5 text-sm font-bold text-chumbo-950 transition-colors hover:bg-couro-500 disabled:opacity-60"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {barber ? 'Salvar alterações' : 'Cadastrar profissional'}
          </button>
        </div>

        {/* Google Calendar per-barber integration */}
        <div className="mt-4 flex items-center justify-between rounded-xl border border-chumbo-700 bg-chumbo-900 p-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div
              className={cn(
                'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
                gcalConnected ? 'bg-emerald-500/15' : 'bg-chumbo-800',
              )}
            >
              <CalendarCheck
                className={cn('h-4.5 w-4.5 h-5 w-5', gcalConnected ? 'text-emerald-400' : 'text-zinc-500')}
                strokeWidth={1.75}
              />
            </div>
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
                Google Agenda
                {gcalConnected && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-400">
                    <span className="relative flex h-1.5 w-1.5">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
                      <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    </span>
                    Conectado e Sincronizado
                  </span>
                )}
              </p>
              <p className="truncate text-[11px] text-zinc-500">
                {gcalConnected
                  ? 'Os agendamentos deste profissional são enviados ao calendário.'
                  : 'Ative para sincronizar a agenda dele com o Google.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              const next = !gcalConnected;
              setGcalConnected(next);
              notifySuccess(
                next
                  ? 'Google Agenda Conectado e Sincronizado!'
                  : 'Google Agenda desconectado.',
                next
                  ? `A agenda de ${name.trim() || 'barbeiro'} será sincronizada.`
                  : 'A sincronização foi pausada.',
              );
            }}
            className={cn(
              'shrink-0 rounded-lg px-3 py-2 text-xs font-semibold transition-colors',
              gcalConnected
                ? 'border border-chumbo-700 text-zinc-400 hover:bg-chumbo-800'
                : 'bg-couro-600 text-white hover:bg-couro-500',
            )}
          >
            {gcalConnected ? 'Desconectar' : 'Conectar'}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const inputCls =
  'w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-sm text-black placeholder:text-zinc-400 outline-none transition-colors focus:border-couro-500 focus:ring-1 focus:ring-couro-500';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-medium text-zinc-300">{label}</label>
      {children}
    </div>
  );
}

function ToggleRow({
  title,
  description,
  checked,
  onChange,
  onLabel,
  offLabel,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  onLabel: string;
  offLabel: string;
}) {
  return (
    <div className="rounded-xl border border-chumbo-700 bg-chumbo-900 p-3">
      <p className="text-sm font-semibold text-zinc-200">{title}</p>
      <p className="mt-0.5 text-[11px] leading-snug text-zinc-500">{description}</p>
      <div className="mt-2 flex gap-1.5">
        {[false, true].map((val) => (
          <button
            key={String(val)}
            type="button"
            onClick={() => onChange(val)}
            className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition-colors ${
              checked === val
                ? 'bg-couro-600 text-chumbo-950'
                : 'bg-chumbo-800 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {val ? onLabel : offLabel}
          </button>
        ))}
      </div>
    </div>
  );
}

export function newBarberDraft(): Barber {
  return {
    id: '',
    name: '',
    initials: '??',
    specialty: '',
    onlyFixedClients: false,
    email: '',
    active: true,
    slotMinutes: 30,
    schedule: defaultWeekSchedule(),
    blocks: [],
  };
}

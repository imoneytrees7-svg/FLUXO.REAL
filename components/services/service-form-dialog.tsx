'use client';

import { useEffect, useState, useRef } from 'react';
import { Loader2, ImagePlus, Trash2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import type { BarberService, ServiceFormValues } from '@/lib/service-types';
import { uploadServiceCover, UploadError } from '@/lib/service-media';
import { cn } from '@/lib/utils';

const QUICK_IMAGES = [
  'https://images.pexels.com/photos/18503633/pexels-photo-18503633.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
  'https://images.pexels.com/photos/9153970/pexels-photo-9153970.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
  'https://images.pexels.com/photos/34702982/pexels-photo-34702982.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
  'https://images.pexels.com/photos/16140415/pexels-photo-16140415.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
];

const CATEGORIES = ['Corte', 'Barba', 'Combo', 'Química', 'Barboterapia'];
const DURATION_PRESETS = [30, 45, 60, 90, 120, 180, 240];

type ServiceFormDialogProps = {
  open: boolean;
  service: BarberService | null;
  onOpenChange: (open: boolean) => void;
  onSave: (values: ServiceFormValues) => Promise<void>;
};

export function ServiceFormDialog({ open, service, onOpenChange, onSave }: ServiceFormDialogProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [price, setPrice] = useState('');
  const [commissionPct, setCommissionPct] = useState('50');
  const [category, setCategory] = useState('Corte');
  const [image, setImage] = useState('');
  const [active, setActive] = useState(true);
  const [onlineBookingEnabled, setOnlineBookingEnabled] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setTitle(service?.title ?? '');
    setDescription(service?.description ?? '');
    setDurationMinutes(service?.durationMinutes ?? 45);
    setPrice(service ? String(service.price) : '');
    setCommissionPct(service ? String(service.commissionPct) : '50');
    setCategory(service?.category ?? 'Corte');
    setImage(service?.image ?? '');
    setActive(service?.active ?? true);
    setOnlineBookingEnabled(service?.onlineBookingEnabled ?? true);
  }, [open, service]);

  const parseNum = (v: string) => Number(v.replace(/\D/g, '') || '0');

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setUploadError('');
    setUploading(true);
    try {
      const url = await uploadServiceCover(file);
      setImage(url);
    } catch (err) {
      setUploadError(
        err instanceof UploadError
          ? err.message
          : 'Não foi possível enviar a imagem.',
      );
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveImage = () => {
    setImage('');
  };

  const durationValid = Number.isInteger(durationMinutes) && durationMinutes >= 5 && durationMinutes <= 2147483647;

  const handleSubmit = async () => {
    if (!title.trim() || uploading || saving || !durationValid) return;
    setSaving(true);
    try {
      await onSave({
        title: title.trim(),
        description: description.trim(),
        durationMinutes,
        price: parseNum(price),
        commissionPct: Math.min(100, parseNum(commissionPct)),
        category,
        image: image || undefined,
        active,
        onlineBookingEnabled,
      });
      onOpenChange(false);
    } catch {
      // Keep the form open so the owner can retry; the parent displays the error.
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto border-chumbo-700 bg-chumbo-800 sm:rounded-2xl">
        <DialogHeader>
          <DialogTitle className="font-display text-xl font-800 text-white tracking-tight">
            {service ? 'Editar Serviço' : 'Novo Serviço'}
          </DialogTitle>
          <DialogDescription className="text-sm text-zinc-400">
            Estes dados aparecem na vitrine de agendamento dos clientes.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <Field label="Nome do Serviço">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Barboterapia Relaxante"
              className={inputCls}
            />
          </Field>

          <Field label="Descrição do serviço">
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              maxLength={500}
              placeholder="Descreva o que será feito e o que está incluído. O cliente verá esta informação antes de confirmar o agendamento."
              className={cn(inputCls, 'resize-y')}
            />
            <p className="mt-1 text-xs text-zinc-500">{description.length}/500 caracteres</p>
          </Field>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Duração em minutos">
              <input
                aria-label="Duração em minutos"
                type="number"
                min={5}
                step={1}
                list="service-duration-suggestions"
                value={durationMinutes || ''}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className={inputCls}
              />
              <datalist id="service-duration-suggestions">
                {DURATION_PRESETS.map((m) => <option key={m} value={m} />)}
              </datalist>
              <p className="mt-1 text-xs text-zinc-400">Digite o tempo necessário. Ex.: 180 para 3 horas ou 300 para 5 horas.</p>
              {!durationValid && <p role="alert" className="mt-1 text-xs text-red-400">Informe uma duração inteira de pelo menos 5 minutos.</p>}
            </Field>
            <Field label="Categoria">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={cn(inputCls, '[color-scheme:light]')}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Preço (R$)">
              <input
                inputMode="numeric"
                value={price}
                onChange={(e) => setPrice(String(parseNum(e.target.value)))}
                placeholder="60"
                className={cn(inputCls, 'tnum')}
              />
            </Field>
            <Field label="Comissão do Barbeiro (%)">
              <input
                inputMode="numeric"
                value={commissionPct}
                onChange={(e) => setCommissionPct(String(parseNum(e.target.value)))}
                placeholder="50"
                className={cn(inputCls, 'tnum')}
              />
            </Field>
          </div>

          {/* Preview + commission calc */}
          <div className="flex items-center justify-between rounded-xl bg-chumbo-900 p-4">
            <div className="flex flex-col">
              <span className="text-xs font-medium uppercase tracking-wider text-zinc-500">
                Comissão por atendimento
              </span>
              <span className="font-display text-2xl font-800 text-couro-300 tnum">
                R$ {Math.round((parseNum(price) * parseNum(commissionPct)) / 100)},00
              </span>
            </div>
            <div className="flex flex-col items-end">
              <span className="text-xs font-medium uppercase tracking-wider text-zinc-500">
                Restante da casa
              </span>
              <span className="font-display text-2xl font-800 text-emerald-400 tnum">
                R$ {parseNum(price) - Math.round((parseNum(price) * parseNum(commissionPct)) / 100)},00
              </span>
            </div>
          </div>

          {/* Cover image: upload + quick picks */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-400">Foto de capa do serviço</label>
            <div className="flex items-start gap-3">
              <div className="relative h-20 w-28 shrink-0 overflow-hidden rounded-lg ring-1 ring-chumbo-700">
                {image ? (
                  <img src={image} alt="" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-chumbo-900">
                    <ImagePlus className="h-5 w-5 text-zinc-600" />
                  </div>
                )}
                {uploading && (
                  <div className="absolute inset-0 flex items-center justify-center bg-chumbo-950/70">
                    <Loader2 className="h-5 w-5 animate-spin text-couro-300" />
                  </div>
                )}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    className="flex items-center gap-1.5 rounded-lg border border-chumbo-700 bg-chumbo-900 px-3 py-2 text-xs font-semibold text-zinc-200 transition-colors hover:border-couro-500 hover:text-couro-300 disabled:opacity-60"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    Enviar foto
                  </button>
                  {image && (
                    <button
                      type="button"
                      onClick={handleRemoveImage}
                      disabled={uploading}
                      className="flex items-center gap-1.5 rounded-lg border border-chumbo-700 bg-chumbo-900 px-3 py-2 text-xs font-semibold text-zinc-400 transition-colors hover:border-red-500/50 hover:text-red-400 disabled:opacity-60"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remover
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_IMAGES.map((url) => (
                    <button
                      key={url}
                      type="button"
                      onClick={() => setImage(url)}
                      className={cn(
                        'overflow-hidden rounded-md ring-1 transition',
                        image === url ? 'ring-2 ring-couro-500' : 'ring-chumbo-700 hover:ring-couro-500',
                      )}
                      aria-label="Escolher imagem sugeria"
                    >
                      <img src={url} alt="" className="h-8 w-12 object-cover" />
                    </button>
                  ))}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => void handleFileSelected(e.target.files?.[0])}
                />
                {uploadError && (
                  <p className="text-[11px] font-medium text-red-400">{uploadError}</p>
                )}
                <p className="text-[11px] text-zinc-500">JPG, PNG ou WebP até 5 MB.</p>
              </div>
            </div>
          </div>

          <ToggleRow
            title="Ativo no sistema"
            description={active
              ? 'Disponível para agendamentos internos e, se habilitado, para clientes online.'
              : 'Inativo — não pode receber novos agendamentos.'}
            checked={active}
            onChange={setActive}
          />
          <ToggleRow
            title="Mostrar no link de agendamento"
            description={onlineBookingEnabled
              ? 'O cliente poderá encontrar e reservar este serviço no link público.'
              : 'Oculto do link público; continua disponível para agendamento manual enquanto estiver ativo.'}
            checked={onlineBookingEnabled}
            onChange={setOnlineBookingEnabled}
          />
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
            disabled={!title.trim() || saving || uploading || !durationValid}
            className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-couro-600 py-2.5 text-sm font-bold text-chumbo-950 transition-colors hover:bg-couro-500 disabled:opacity-60"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {service ? 'Salvar alterações' : 'Cadastrar serviço'}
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
      <label className="mb-1.5 block text-xs font-medium text-zinc-400">{label}</label>
      {children}
    </div>
  );
}

function ToggleRow({
  title,
  description,
  checked,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-chumbo-700 bg-chumbo-900 p-3">
      <div className="min-w-0 pr-3">
        <p className="text-sm font-semibold text-zinc-200">{title}</p>
        <p className="mt-0.5 text-[11px] leading-snug text-zinc-500">{description}</p>
      </div>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        className={cn(
          'relative h-6 w-11 shrink-0 overflow-hidden rounded-full p-0.5 transition-colors duration-200',
          checked ? 'bg-emerald-600' : 'bg-chumbo-700',
        )}
        aria-label={checked ? 'Desativar serviço' : 'Ativar serviço'}
      >
        <span
          className={cn(
            'block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200',
            checked ? 'translate-x-[20px]' : 'translate-x-0',
          )}
        />
      </button>
    </div>
  );
}

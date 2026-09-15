'use client';

import { Clock, Pencil, Tag, Timer } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import type { Service } from '@/lib/services-data';

type ServiceDialogProps = {
  service: Service | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function ServiceDialog({
  service,
  open,
  onOpenChange,
}: ServiceDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg p-0 overflow-hidden border-chumbo-700 bg-chumbo-800 sm:rounded-2xl">
        {service && (
          <>
            {/* Enlarged photo */}
            <div className="relative h-64 sm:h-72 w-full overflow-hidden">
              <img
                src={service.image}
                alt={service.title}
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-chumbo-800 via-chumbo-800/20 to-transparent" />
              <span className="absolute top-4 left-4 rounded-full bg-couro-600/90 px-3 py-1 text-xs font-semibold text-white backdrop-blur-sm">
                {service.category}
              </span>
            </div>

            <div className="px-6 pb-6 -mt-8 relative z-10">
              <DialogHeader className="space-y-2">
                <DialogTitle className="font-display text-2xl font-700 text-zinc-50 tracking-tight">
                  {service.title}
                </DialogTitle>
                <DialogDescription className="text-sm text-zinc-400 leading-relaxed">
                  {service.description}
                </DialogDescription>
              </DialogHeader>

              {/* Meta row */}
              <div className="mt-5 flex items-center gap-4">
                <div className="flex items-center gap-2 text-zinc-300">
                  <Timer className="h-4 w-4 text-couro-300" strokeWidth={1.75} />
                  <span className="text-sm font-medium tnum">
                    {service.duration}
                  </span>
                </div>
                <div className="h-4 w-px bg-chumbo-700" />
                <div className="flex items-center gap-2 text-zinc-300">
                  <Tag className="h-4 w-4 text-couro-300" strokeWidth={1.75} />
                  <span className="text-sm font-medium">
                    {service.category}
                  </span>
                </div>
              </div>

              {/* Price highlight */}
              <div className="mt-6 flex items-end justify-between rounded-xl bg-chumbo-900 p-4">
                <div className="flex flex-col">
                  <span className="text-xs font-medium uppercase tracking-wider text-zinc-500">
                    Valor do serviço
                  </span>
                  <span className="font-display text-4xl font-800 text-couro-300 tnum tracking-tight">
                    R$ {service.price.toLocaleString('pt-BR')},00
                  </span>
                </div>
                <Clock className="h-8 w-8 text-couro-600" strokeWidth={1.5} />
              </div>

              {/* Action button */}
              <button className="mt-5 w-full inline-flex items-center justify-center gap-2 rounded-lg bg-couro-600 py-3 text-sm font-semibold text-white transition-colors hover:bg-couro-700">
                <Pencil className="h-4 w-4" strokeWidth={2} />
                Editar Serviço
              </button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

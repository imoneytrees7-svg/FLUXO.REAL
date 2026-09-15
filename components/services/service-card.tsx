'use client';

import { Clock } from 'lucide-react';
import type { Service } from '@/lib/services-data';

type ServiceCardProps = {
  service: Service;
  onClick: () => void;
};

export function ServiceCard({ service, onClick }: ServiceCardProps) {
  return (
    <button
      onClick={onClick}
      className="group relative aspect-[4/5] w-full overflow-hidden rounded-2xl bg-chumbo-800 shadow-card transition-all duration-300 hover:shadow-card-hover hover:ring-2 hover:ring-couro-500 focus:outline-none focus:ring-2 focus:ring-couro-500 animate-fade-in-up"
      aria-label={`Ver detalhes de ${service.title}`}
    >
      {/* Photo */}
      <img
        src={service.image}
        alt={service.title}
        className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        loading="lazy"
      />

      {/* Dark gradient overlay for legibility */}
      <div className="absolute inset-0 bg-gradient-to-t from-chumbo-950 via-chumbo-950/40 to-transparent" />

      {/* Category chip */}
      <span className="absolute top-3 left-3 rounded-full bg-chumbo-950/70 px-2.5 py-1 text-[11px] font-semibold text-couro-300 backdrop-blur-sm">
        {service.category}
      </span>

      {/* Duration chip */}
      <span className="absolute top-3 right-3 flex items-center gap-1 rounded-full bg-chumbo-950/70 px-2.5 py-1 text-[11px] font-medium text-zinc-300 backdrop-blur-sm">
        <Clock className="h-3 w-3" strokeWidth={2} />
        {service.duration}
      </span>

      {/* Title overlay */}
      <div className="absolute inset-x-0 bottom-0 p-4 text-left">
        <h3 className="font-display text-lg font-700 text-white tracking-tight leading-snug">
          {service.title}
        </h3>
        <span className="mt-1 inline-block text-sm font-semibold text-couro-300 tnum">
          R$ {service.price.toLocaleString('pt-BR')},00
        </span>
      </div>
    </button>
  );
}

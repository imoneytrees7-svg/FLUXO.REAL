type FluxoRealLogoProps = {
  className?: string;
};

/** The scissors take the place of the x in Fluxo at every size. */
export function FluxoRealLogo({ className = '' }: FluxoRealLogoProps) {
  return (
    <span
      role="img"
      aria-label="Fluxo Real"
      className={`inline-flex items-baseline whitespace-nowrap font-display font-extrabold tracking-tight text-white ${className}`}
    >
      <span aria-hidden="true">Flu</span>
      <span className="relative -mx-[0.04em] inline-flex w-[0.63em] translate-y-[0.075em] items-center justify-center self-baseline align-baseline text-couro-300" aria-hidden="true">
        <svg viewBox="0 0 36 40" fill="none" className="h-[0.88em] w-[0.66em]" focusable="false">
          <path d="M8 5 30 35M29 5 7 35" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
          <circle cx="8" cy="34" r="4.5" fill="#0C0A09" stroke="currentColor" strokeWidth="2.4" />
          <circle cx="29" cy="34" r="4.5" fill="#0C0A09" stroke="currentColor" strokeWidth="2.4" />
          <circle cx="18.3" cy="19.5" r="1.6" fill="currentColor" />
        </svg>
      </span>
      <span aria-hidden="true">o&nbsp;<span className="text-couro-300">Real</span></span>
    </span>
  );
}

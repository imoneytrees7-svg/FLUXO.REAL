export function FullScreenLoader({ label = 'Carregando...' }: { label?: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-chumbo-900">
      <div className="flex flex-col items-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-chumbo-700 border-t-couro-500" />
        <p className="text-sm text-zinc-500">{label}</p>
      </div>
    </div>
  );
}

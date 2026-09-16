// The customer booking area is fully public — anyone with the link can
// schedule an appointment without signing in. No auth gate here.
export default function CustomerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-chumbo-950 text-zinc-100 antialiased">
      {children}
    </div>
  );
}

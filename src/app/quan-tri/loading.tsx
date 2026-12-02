export default function AdminLoading() {
  return (
    <div className="space-y-5 animate-pulse">
      <div className="h-8 w-64 rounded-xl bg-[#EAE2D6]" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-28 rounded-2xl border border-[#E8E1D5] bg-white p-5" />
        ))}
      </div>
      <div className="h-64 rounded-2xl border border-[#E8E1D5] bg-white p-5" />
    </div>
  );
}

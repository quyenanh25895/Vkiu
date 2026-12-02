export default function ClassroomLoading() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 animate-pulse">
      <div className="h-36 rounded-3xl border border-[#E8E1D5] bg-white" />
      <div className="grid gap-4 md:grid-cols-2">
        <div className="h-44 rounded-2xl border border-[#E8E1D5] bg-white" />
        <div className="h-44 rounded-2xl border border-[#E8E1D5] bg-white" />
      </div>
    </div>
  );
}

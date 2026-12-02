export default function ClassroomLoading() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <div className="flex items-center gap-3 rounded-2xl border border-[#E8E1D5] bg-white px-5 py-3 shadow-xs">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#9B3B2E] border-t-transparent" />
        <span className="text-sm font-medium text-[#544C44]">
          Đang tải khu vực lớp học...
        </span>
      </div>
    </div>
  );
}

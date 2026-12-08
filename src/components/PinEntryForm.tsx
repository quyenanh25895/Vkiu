"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Gamepad2, Loader2 } from "lucide-react";

export function PinEntryForm() {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = pin.replace(/\D/g, "").slice(0, 6);
    if (cleaned.length !== 6) {
      setError("Vui lòng nhập đủ 6 chữ số mã PIN phòng chơi.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`/api/game/${cleaned}`, { cache: "no-store" });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "Không tìm thấy phòng chơi với mã PIN này.");
        setLoading(false);
        return;
      }
      router.push(`/choi/${cleaned}`);
    } catch {
      setError("Không thể kết nối máy chủ. Vui lòng thử lại.");
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6 space-y-4">
      <div>
        <label
          htmlFor="game-pin-input"
          className="block text-xs font-bold uppercase tracking-[0.16em] text-[#8F2D22]"
        >
          Nhập mã PIN 6 chữ số
        </label>
        <input
          id="game-pin-input"
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="one-time-code"
          autoFocus
          value={pin}
          onChange={(e) => {
            setPin(e.target.value.replace(/\D/g, "").slice(0, 6));
            if (error) setError(null);
          }}
          placeholder="000000"
          maxLength={6}
          className="font-display mt-2 w-full rounded-2xl border-2 border-[#D8CCB8] bg-[#FFFDF9] py-4 pl-[calc(1rem+0.2em)] pr-4 text-center text-2xl font-extrabold tracking-[0.2em] text-[#1C1917] tabular-nums placeholder:text-[#D5C9B6] focus:border-[#8F2D22] focus:outline-none min-[380px]:pl-[calc(1rem+0.25em)] min-[380px]:text-3xl min-[380px]:tracking-[0.25em] sm:pl-[calc(1rem+0.3em)] sm:text-4xl sm:tracking-[0.3em]"
        />
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-center text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={loading || pin.length < 6}
        className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#8F2D22] px-5 py-3 text-base font-bold text-white shadow-sm transition-colors hover:bg-[#732219] disabled:cursor-not-allowed disabled:opacity-55"
      >
        {loading ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin" />
            <span>Đang tìm phòng...</span>
          </>
        ) : (
          <>
            <Gamepad2 className="h-5 w-5" />
            <span>Vào phòng chơi</span>
            <ArrowRight className="h-4 w-4" />
          </>
        )}
      </button>
    </form>
  );
}

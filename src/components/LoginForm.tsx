"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, LogIn } from "lucide-react";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const lockedError = searchParams.get("error") === "locked";

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    lockedError ? "Tài khoản của bạn hiện đang bị khóa. Vui lòng liên hệ cô giáo." : null
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const result = await signIn("credentials", {
        identifier: identifier.trim(),
        password,
        redirect: false,
      });

      if (result?.error) {
        setError("Sai tên đăng nhập/email, mật khẩu, hoặc tài khoản đã bị khóa.");
        setLoading(false);
        return;
      }

      router.push("/lop-hoc");
      router.refresh();
    } catch {
      setError("Có lỗi xảy ra khi đăng nhập. Vui lòng thử lại.");
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="login-id" className="block text-sm font-medium text-[#1C1917]">
          Tên đăng nhập hoặc Email
        </label>
        <input
          id="login-id"
          type="text"
          required
          autoComplete="username"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          placeholder="Ví dụ: hocsinh1 hoặc giaovien"
          className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#D3C5AE] bg-[#FFFDF9] px-3.5 py-2.5 text-base text-[#1C1917] placeholder:text-[#8C837A] transition-colors focus:border-[#8F2D22] focus:outline-none focus:ring-2 focus:ring-[#8F2D22]/20 sm:text-sm"
        />
      </div>

      <div>
        <label htmlFor="login-password" className="block text-sm font-medium text-[#1C1917]">
          Mật khẩu
        </label>
        <input
          id="login-password"
          type="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Nhập mật khẩu do giáo viên cấp"
          className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#D3C5AE] bg-[#FFFDF9] px-3.5 py-2.5 text-base text-[#1C1917] placeholder:text-[#8C837A] transition-colors focus:border-[#8F2D22] focus:outline-none focus:ring-2 focus:ring-[#8F2D22]/20 sm:text-sm"
        />
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={loading}
        className="inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#8F2D22] px-5 py-3 text-sm font-semibold text-[#FFFDF9] shadow-sm transition-colors hover:bg-[#732219] disabled:cursor-not-allowed disabled:opacity-60"
      >
        <LogIn className="h-4 w-4" aria-hidden="true" />
        {loading ? "Đang đăng nhập..." : "Đăng nhập vào lớp học"}
      </button>
    </form>
  );
}

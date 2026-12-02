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
        <label htmlFor="login-id" className="block text-sm font-medium text-[#2C2824]">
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
          className="mt-1.5 w-full rounded-xl border border-[#D8CEC0] bg-white px-3.5 py-2.5 text-sm text-[#1F2421] focus:border-[#9B3B2E] focus:outline-none focus:ring-2 focus:ring-[#9B3B2E]/20"
        />
      </div>

      <div>
        <label htmlFor="login-password" className="block text-sm font-medium text-[#2C2824]">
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
          className="mt-1.5 w-full rounded-xl border border-[#D8CEC0] bg-white px-3.5 py-2.5 text-sm text-[#1F2421] focus:border-[#9B3B2E] focus:outline-none focus:ring-2 focus:ring-[#9B3B2E]/20"
        />
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={loading}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#9B3B2E] px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#7F2E23] disabled:opacity-60 transition-colors"
      >
        <LogIn className="h-4 w-4" />
        {loading ? "Đang đăng nhập..." : "Đăng nhập vào lớp học"}
      </button>
    </form>
  );
}

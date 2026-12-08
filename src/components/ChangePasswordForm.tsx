"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2, KeyRound } from "lucide-react";

export function ChangePasswordForm() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus(null);

    if (newPassword !== confirmPassword) {
      setStatus({ type: "err", text: "Mật khẩu xác nhận không khớp." });
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/account/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus({ type: "err", text: data.error || "Không thể đổi mật khẩu." });
      } else {
        setStatus({ type: "ok", text: "Đã đổi mật khẩu thành công!" });
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
      }
    } catch {
      setStatus({ type: "err", text: "Lỗi kết nối mạng." });
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-[#4A433C]">
          Mật khẩu hiện tại *
        </label>
        <input
          type="password"
          required
          autoComplete="current-password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          className="mt-1 w-full min-w-0 rounded-xl border border-[#D8CEC0] bg-white px-3.5 py-2 text-base sm:text-sm"
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="min-w-0">
          <label className="block text-xs font-semibold text-[#4A433C]">
            Mật khẩu mới (tối thiểu 6 ký tự) *
          </label>
          <input
            type="password"
            required
            minLength={6}
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="mt-1 w-full min-w-0 rounded-xl border border-[#D8CEC0] bg-white px-3.5 py-2 text-base sm:text-sm"
          />
        </div>
        <div className="min-w-0">
          <label className="block text-xs font-semibold text-[#4A433C]">
            Nhập lại mật khẩu mới *
          </label>
          <input
            type="password"
            required
            minLength={6}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="mt-1 w-full min-w-0 rounded-xl border border-[#D8CEC0] bg-white px-3.5 py-2 text-base sm:text-sm"
          />
        </div>
      </div>

      {status && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium ${
            status.type === "ok"
              ? "border border-[#2F5D50]/30 bg-[#EDF5F2] text-[#2F5D50]"
              : "border border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {status.type === "ok" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{status.text}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={loading}
        className="inline-flex items-center gap-1.5 rounded-xl bg-[#1F2421] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#3A332C] disabled:opacity-60"
      >
        <KeyRound className="h-4 w-4" />
        {loading ? "Đang cập nhật..." : "Cập nhật mật khẩu"}
      </button>
    </form>
  );
}

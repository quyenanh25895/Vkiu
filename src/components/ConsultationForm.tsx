"use client";

import { useState } from "react";
import { CheckCircle2, Send } from "lucide-react";

export function ConsultationForm() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [grade, setGrade] = useState("Lớp 12 — Ôn thi THPT");
  const [note, setNote] = useState("");
  const [hpFaxCode, setHpFaxCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/consultations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone, grade, note, hpFaxCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể gửi yêu cầu.");
      } else {
        setSuccess(true);
        setName("");
        setPhone("");
        setNote("");
      }
    } catch {
      setError("Lỗi kết nối mạng. Vui lòng thử lại sau.");
    } finally {
      setSubmitting(false);
    }
  }

  if (success) {
    return (
      <div
        role="status"
        className="rounded-2xl border border-[#2F5D50]/30 bg-[#EDF5F2] p-6 text-center"
      >
        <CheckCircle2 className="mx-auto h-10 w-10 text-[#2F5D50]" />
        <h3 className="font-literary mt-3 text-xl font-bold text-[#1F2421]">
          Đã gửi thông tin đăng ký!
        </h3>
        <p className="mt-2 text-sm text-[#4A433C]">
          Cô sẽ liên hệ lại qua số điện thoại/Zalo trong thời gian sớm nhất để tư vấn lịch học phù hợp.
        </p>
        <button
          type="button"
          onClick={() => setSuccess(false)}
          className="mt-4 rounded-lg border border-[#2F5D50] px-4 py-2 text-sm font-medium text-[#2F5D50] hover:bg-[#2F5D50] hover:text-white transition-colors"
        >
          Gửi thêm đăng ký khác
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="sr-only" aria-hidden="true">
        <label htmlFor="consult-hp-fax">Mã nội bộ</label>
        <input
          id="consult-hp-fax"
          name="hp_fax_code"
          type="text"
          tabIndex={-1}
          autoComplete="new-password"
          value={hpFaxCode}
          onChange={(e) => setHpFaxCode(e.target.value)}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="min-w-0">
          <label htmlFor="consult-name" className="block text-sm font-medium text-[#2C2824]">
            Họ tên phụ huynh / học sinh <span className="text-[#9B3B2E]">*</span>
          </label>
          <input
            id="consult-name"
            type="text"
            required
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ví dụ: Nguyễn Minh Quân"
            className="mt-1.5 w-full min-w-0 rounded-xl border border-[#D8CEC0] bg-white px-3.5 py-2.5 text-base text-[#1F2421] placeholder:text-[#9A9188] focus:border-[#9B3B2E] focus:outline-none focus:ring-2 focus:ring-[#9B3B2E]/20 sm:text-sm"
          />
        </div>

        <div className="min-w-0">
          <label htmlFor="consult-phone" className="block text-sm font-medium text-[#2C2824]">
            Số điện thoại / Zalo <span className="text-[#9B3B2E]">*</span>
          </label>
          <input
            id="consult-phone"
            type="tel"
            required
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="09xx xxx xxx"
            className="mt-1.5 w-full min-w-0 rounded-xl border border-[#D8CEC0] bg-white px-3.5 py-2.5 text-base text-[#1F2421] placeholder:text-[#9A9188] focus:border-[#9B3B2E] focus:outline-none focus:ring-2 focus:ring-[#9B3B2E]/20 sm:text-sm"
          />
        </div>
      </div>

      <div className="min-w-0">
        <label htmlFor="consult-grade" className="block text-sm font-medium text-[#2C2824]">
          Lớp / Khóa học quan tâm
        </label>
        <select
          id="consult-grade"
          value={grade}
          onChange={(e) => setGrade(e.target.value)}
          className="mt-1.5 w-full min-w-0 rounded-xl border border-[#D8CEC0] bg-white px-3.5 py-2.5 text-base text-[#1F2421] focus:border-[#9B3B2E] focus:outline-none focus:ring-2 focus:ring-[#9B3B2E]/20 sm:text-sm"
        >
          <option value="Lớp 12 — Ôn thi THPT">Lớp 12 — Ôn thi THPT Quốc gia</option>
          <option value="Lớp 9 — Luyện thi vào 10">Lớp 9 — Luyện thi vào lớp 10</option>
          <option value="Lớp 10–11 — Bồi dưỡng cơ bản & nâng cao">Lớp 10–11 — Bồi dưỡng Ngữ văn</option>
          <option value="Tư vấn lộ trình cá nhân">Tư vấn lộ trình cá nhân</option>
        </select>
      </div>

      <div>
        <label htmlFor="consult-note" className="block text-sm font-medium text-[#2C2824]">
          Lời nhắn hoặc câu hỏi thêm
        </label>
        <textarea
          id="consult-note"
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Chia sẻ mục tiêu điểm số, khung giờ rảnh trong tuần..."
          className="mt-1.5 w-full min-w-0 rounded-xl border border-[#D8CEC0] bg-white px-3.5 py-2.5 text-base text-[#1F2421] placeholder:text-[#9A9188] focus:border-[#9B3B2E] focus:outline-none focus:ring-2 focus:ring-[#9B3B2E]/20 sm:text-sm"
        />
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-2 text-sm text-red-700 border border-red-200">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#9B3B2E] px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#7F2E23] disabled:opacity-60 transition-colors sm:w-auto"
      >
        <Send className="h-4 w-4" />
        {submitting ? "Đang gửi thông tin..." : "Gửi đăng ký tư vấn"}
      </button>
    </form>
  );
}

"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { Crown, Loader2, Play, Shield, User } from "lucide-react";
import { createGameRoom } from "@/app/quan-tri/actions";
import { TEAM_PRESETS } from "@/lib/game";

type QuizRoomMode = "CLASSIC" | "TEAM_BATTLE" | "MILLIONAIRE";

function SubmitRoomButton({ mode }: { mode: QuizRoomMode }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#244F44] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#1B3D34] disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Đang mở phòng...</span>
        </>
      ) : (
        <>
          <Play className="h-4 w-4" />
          <span>
            {mode === "TEAM_BATTLE"
              ? "Mở phòng Đấu tổ & Sinh mã PIN"
              : mode === "MILLIONAIRE"
                ? "Mở phòng Triệu phú & Sinh mã PIN"
                : "Mở phòng & Sinh mã PIN 6 số"}
          </span>
        </>
      )}
    </button>
  );
}

interface PlayableQuizOption {
  id: string;
  title: string;
  targetGrade: string;
  mcqCount: number;
}

export function ExistingQuizRoomForm({
  quizzes,
}: {
  quizzes: PlayableQuizOption[];
}) {
  const [mode, setMode] = useState<QuizRoomMode>("CLASSIC");
  const [teamNames, setTeamNames] = useState(TEAM_PRESETS[0].names.join(", "));

  return (
    <form action={createGameRoom} className="mt-4 space-y-4">
      <input type="hidden" name="mode" value={mode} />

      <div className="min-w-0">
        <label
          htmlFor="existing-quiz-id"
          className="block text-xs font-semibold text-[#3A332C]"
        >
          Chọn đề trắc nghiệm *
        </label>
        <select
          id="existing-quiz-id"
          name="quizId"
          required
          className="mt-1.5 w-full min-w-0 max-w-full rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] px-3 py-2.5 text-sm text-[#1C1917] focus:border-[#244F44] focus:outline-none"
        >
          {quizzes.map((q) => (
            <option key={q.id} value={q.id}>
              {q.title} ({q.mcqCount} câu MCQ
              {q.targetGrade ? ` • Lớp ${q.targetGrade}` : ""})
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor="room-custom-title"
          className="block text-xs font-semibold text-[#3A332C]"
        >
          Tên hiển thị phòng (tùy chọn)
        </label>
        <input
          id="room-custom-title"
          name="title"
          type="text"
          maxLength={180}
          placeholder="Để trống sẽ dùng đúng tên của đề thi"
          className="mt-1.5 w-full rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] px-3.5 py-2.5 text-sm text-[#1C1917] placeholder:text-[#A39A8E] focus:border-[#244F44] focus:outline-none"
        />
      </div>

      <div className="min-w-0">
        <label
          htmlFor="room-seconds"
          className="block text-xs font-semibold text-[#3A332C]"
        >
          Thời gian mỗi câu hỏi
        </label>
        <select
          id="room-seconds"
          name="secondsPerQuestion"
          defaultValue="25"
          className="mt-1.5 w-full min-w-0 max-w-full rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] px-3 py-2.5 text-sm text-[#1C1917] focus:border-[#244F44] focus:outline-none"
        >
          <option value="15">15 giây (Tốc độ cao)</option>
          <option value="20">20 giây (Nhanh)</option>
          <option value="25">25 giây (Tiêu chuẩn)</option>
          <option value="30">30 giây (Thoải mái)</option>
          <option value="45">45 giây (Đọc hiểu dài)</option>
          <option value="60">60 giây (Suy luận kỹ)</option>
        </select>
      </div>

      <div className="min-w-0">
        <span className="block text-xs font-semibold text-[#3A332C]">
          Chế độ phòng chơi
        </span>
        <div className="mt-1.5 grid grid-cols-1 gap-2 min-[420px]:grid-cols-3">
          <button
            type="button"
            onClick={() => setMode("CLASSIC")}
            aria-pressed={mode === "CLASSIC"}
            className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border-2 px-3 py-2 text-xs font-bold transition-colors ${
              mode === "CLASSIC"
                ? "border-[#8F2D22] bg-[#FAF2E8] text-[#8F2D22]"
                : "border-[#E5DCCB] bg-[#FFFDF9] text-[#57534E] hover:border-[#B8925A]"
            }`}
          >
            <User className="h-3.5 w-3.5 shrink-0" />
            <span>Cá nhân</span>
          </button>
          <button
            type="button"
            onClick={() => setMode("TEAM_BATTLE")}
            aria-pressed={mode === "TEAM_BATTLE"}
            className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border-2 px-3 py-2 text-xs font-bold transition-colors ${
              mode === "TEAM_BATTLE"
                ? "border-[#244F44] bg-[#EDF5F2] text-[#244F44]"
                : "border-[#E5DCCB] bg-[#FFFDF9] text-[#57534E] hover:border-[#B8925A]"
            }`}
          >
            <Shield className="h-3.5 w-3.5 shrink-0" />
            <span>Đấu tổ</span>
          </button>
          <button
            type="button"
            onClick={() => setMode("MILLIONAIRE")}
            aria-pressed={mode === "MILLIONAIRE"}
            className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border-2 px-3 py-2 text-xs font-bold transition-colors ${
              mode === "MILLIONAIRE"
                ? "border-[#9A6B2F] bg-[#FAF5EA] text-[#7A5221]"
                : "border-[#E5DCCB] bg-[#FFFDF9] text-[#57534E] hover:border-[#B8925A]"
            }`}
          >
            <Crown className="h-3.5 w-3.5 shrink-0" />
            <span>Triệu phú</span>
          </button>
        </div>
      </div>

      {mode === "MILLIONAIRE" && (
        <div className="rounded-xl border border-[#D8BE8D] bg-[#FAF5EA] p-3 text-xs text-[#7A5221]">
          <strong>Ai là Triệu phú Văn học:</strong> Cần đề có tối thiểu{" "}
          <strong>5 câu MCQ</strong> (tối đa 15 bậc). Tự động bật Mốc an toàn và
          3 quyền trợ giúp bảo vệ phía server (50:50, Hỏi cô AI, Vượt câu).
        </div>
      )}

      {mode === "TEAM_BATTLE" && (
        <div className="rounded-xl border border-[#244F44]/25 bg-[#F4F8F6] p-3.5">
          <label
            htmlFor="existing-room-teams"
            className="block text-xs font-semibold text-[#244F44]"
          >
            Tên các đội (ngăn cách bằng dấu phẩy, 2–6 đội)
          </label>
          <input
            id="existing-room-teams"
            name="teamNames"
            type="text"
            value={teamNames}
            onChange={(e) => setTeamNames(e.target.value)}
            maxLength={300}
            className="mt-1.5 w-full rounded-lg border border-[#C7D9D3] bg-white px-3 py-2 text-xs text-[#1C1917] focus:border-[#244F44] focus:outline-none"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {TEAM_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setTeamNames(preset.names.join(", "))}
                className="rounded-full border border-[#C7D9D3] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#244F44] hover:bg-[#E7F2EE]"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <SubmitRoomButton mode={mode} />
    </form>
  );
}

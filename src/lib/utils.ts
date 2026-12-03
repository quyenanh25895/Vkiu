export function getYouTubeEmbedUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube-nocookie\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
  ];
  for (const regex of patterns) {
    const match = trimmed.match(regex);
    if (match && match[1]) {
      return `https://www.youtube-nocookie.com/embed/${match[1]}?rel=0`;
    }
  }
  return null;
}

export function formatDateTimeVN(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins} phút ${secs.toString().padStart(2, "0")} giây`;
}

export const MATERIAL_CATEGORY_LABELS: Record<string, string> = {
  LESSON_PLAN: "Giáo án / Lý thuyết",
  WORKSHEET: "Phiếu bài tập",
  ANSWER_KEY: "Đáp án & Hướng dẫn",
  MOCK_EXAM: "Đề thi thử",
};

export const CONSULTATION_STATUS_LABELS: Record<string, string> = {
  NEW: "Mới gửi",
  CONTACTED: "Đã liên hệ",
  ENROLLED: "Đã nhập học",
};

export const GRADE_LEVELS = ["6", "7", "8", "9", "10", "11", "12"] as const;

export function formatTargetClassLabel(
  targetGrade?: string | null,
  classGroup?: { name: string; classCode?: string | null; gradeLevel?: string | null } | null
): string {
  if (classGroup) {
    return classGroup.classCode
      ? `Lớp ${classGroup.classCode}`
      : classGroup.name;
  }
  if (targetGrade) {
    return `Khối ${targetGrade} (Tất cả mã lớp)`;
  }
  return "Tất cả các lớp";
}

export interface QuestionSectionGroup<T> {
  sectionTitle: string;
  sectionPassage: string;
  items: Array<{ question: T; globalIndex: number }>;
}

/**
 * Gom nhóm câu hỏi liên tiếp có cùng sectionTitle vào chung 1 khối với đề bài/ngữ liệu của riêng phần đó,
 * tránh lẫn câu hỏi giữa các đề (VD: Đề 7 và Đề 8) khi nằm chung trong 1 bài luyện tập.
 */
export function groupQuestionsBySection<
  T extends { sectionTitle?: string | null; sectionPassage?: string | null }
>(questions: T[]): QuestionSectionGroup<T>[] {
  const groups: QuestionSectionGroup<T>[] = [];

  questions.forEach((q, idx) => {
    const title = (q.sectionTitle ?? "").trim();
    const passage = (q.sectionPassage ?? "").trim();
    const last = groups[groups.length - 1];

    if (last && last.sectionTitle === title && last.sectionPassage === passage) {
      last.items.push({ question: q, globalIndex: idx });
    } else {
      groups.push({
        sectionTitle: title,
        sectionPassage: passage,
        items: [{ question: q, globalIndex: idx }],
      });
    }
  });

  return groups;
}

/**
 * Định dạng điểm số không làm tròn mất bước 0.25 (VD: 2.75 -> "2.75", 8.5 -> "8.5", 9 -> "9.0").
 */
export function formatScore(score: number): string {
  const rounded = Math.round(score * 100) / 100;
  if (Math.abs(rounded * 10 - Math.round(rounded * 10)) > 1e-6) {
    return rounded.toFixed(2);
  }
  return rounded.toFixed(1);
}

/**
 * Thang điểm hiển thị tối đa của 1 đề:
 * - Đề Tự luận / Kết hợp có tổng điểm tối đa <= 10 (VD: Đọc hiểu 3đ, 4đ, hoặc đề 10đ): dùng đúng tổng điểm.
 * - Đề Trắc nghiệm thuần hoặc tổng > 10: thang 10.
 */
export function getQuizScaleMax(
  questions: Array<{ questionType: string; maxScore: number }>
): number {
  const hasEssay = questions.some((q) => q.questionType === "ESSAY");
  const totalMax = questions.reduce((sum, q) => sum + q.maxScore, 0);
  if (hasEssay && totalMax > 0 && totalMax <= 10) {
    return Math.round(totalMax * 100) / 100;
  }
  return 10;
}

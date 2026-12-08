import { prisma } from "@/lib/prisma";

export type AnswerRevealMode =
  | "AUTO"
  | "AFTER_SUBMIT"
  | "AFTER_GRADED"
  | "AFTER_CLOSE";

export const ANSWER_REVEAL_LABELS: Record<AnswerRevealMode, string> = {
  AUTO: "Tự động bảo mật (Ẩn barem khi chờ chấm / chưa qua hạn đóng đề)",
  AFTER_SUBMIT: "Hiện ngay sau khi học sinh nộp bài",
  AFTER_GRADED: "Chỉ hiện sau khi cô chấm xong bài",
  AFTER_CLOSE: "Chỉ hiện sau thời điểm đóng đề",
};

interface AccessUser {
  role: string;
  classGroupId: string | null;
  classGroup: { gradeLevel: string } | null;
}

interface TargetScope {
  isPublic?: boolean;
  targetGrade: string;
  classGroupId: string | null;
}

interface AccessQuiz extends TargetScope {
  isGameOnly?: boolean;
  course?: TargetScope | null;
}

function matchesTargetScope(
  user: AccessUser,
  target: TargetScope,
  allowPublic: boolean
): boolean {
  if (user.role === "TEACHER") return true;
  if (allowPublic && target.isPublic) return true;

  if (target.classGroupId) {
    return user.classGroupId !== null && user.classGroupId === target.classGroupId;
  }
  if (target.targetGrade) {
    const studentGrade = user.classGroup?.gradeLevel ?? "";
    return studentGrade !== "" && studentGrade === target.targetGrade;
  }
  return true;
}

/**
 * Kiểm tra học sinh có quyền truy cập Chuyên đề / Bài giảng hay không.
 * Nhất quán 100% với bộ lọc `courseWhere` ở /lop-hoc (và tránh lỗi null === null).
 */
export function canUserAccessCourse(user: AccessUser, course: TargetScope): boolean {
  return matchesTargetScope(user, course, true);
}

/**
 * Kiểm tra học sinh có thuộc đúng Khối/Mã lớp của đề (và chuyên đề gắn kèm) hay không.
 * Nhất quán 100% với bộ lọc `quizzes` ở /lop-hoc.
 */
export function canUserAccessQuiz(user: AccessUser, quiz: AccessQuiz): boolean {
  if (user.role === "TEACHER") return true;
  if (quiz.isGameOnly) return false;
  if (!matchesTargetScope(user, quiz, false)) return false;
  if (quiz.course && !matchesTargetScope(user, quiz.course, true)) return false;
  return true;
}

export function getQuizRevealSettingKey(quizId: string): string {
  return `QUIZ_REVEAL_${quizId}`;
}

export interface QuizShuffleSettings {
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
}

export function getQuizShuffleSettingKey(quizId: string): string {
  return `QUIZ_SHUFFLE_${quizId}`;
}

export async function getQuizShuffleSettings(
  quizId: string
): Promise<QuizShuffleSettings> {
  const row = await prisma.appSetting.findUnique({
    where: { key: getQuizShuffleSettingKey(quizId) },
    select: { value: true },
  });
  if (!row?.value) {
    return { shuffleQuestions: false, shuffleOptions: false };
  }
  try {
    const parsed = JSON.parse(row.value) as Partial<QuizShuffleSettings>;
    return {
      shuffleQuestions: parsed.shuffleQuestions === true,
      shuffleOptions: parsed.shuffleOptions === true,
    };
  } catch {
    return { shuffleQuestions: false, shuffleOptions: false };
  }
}

export async function getQuizRevealMode(quizId: string): Promise<AnswerRevealMode> {
  const row = await prisma.appSetting.findUnique({
    where: { key: getQuizRevealSettingKey(quizId) },
    select: { value: true },
  });
  const val = row?.value;
  if (
    val === "AFTER_SUBMIT" ||
    val === "AFTER_GRADED" ||
    val === "AFTER_CLOSE" ||
    val === "AUTO"
  ) {
    return val;
  }
  return "AUTO";
}

/**
 * Quyết định có được trả về đáp án đúng (correctOption) và hướng dẫn chấm (explanationMarkdown)
 * cho người dùng sau khi nộp bài hay không. Giáo viên luôn xem được.
 */
export function evaluateAnswerReveal(params: {
  userRole: string;
  mode: AnswerRevealMode;
  gradingStatus: string;
  hasEssay: boolean;
  closeAt: Date | null;
  submittedCount: number;
  maxAttempts: number;
  now?: Date;
}): { canReveal: boolean; reason: string | null } {
  if (params.userRole === "TEACHER") {
    return { canReveal: true, reason: null };
  }

  const now = params.now ?? new Date();
  const isBeforeClose = Boolean(params.closeAt && now < params.closeAt);

  if (params.mode === "AFTER_SUBMIT") {
    return { canReveal: true, reason: null };
  }

  if (params.mode === "AFTER_CLOSE") {
    if (isBeforeClose) {
      return {
        canReveal: false,
        reason: "Đáp án và hướng dẫn chấm sẽ được mở sau thời điểm đóng đề.",
      };
    }
    if (params.hasEssay && params.gradingStatus === "PENDING_REVIEW") {
      return {
        canReveal: false,
        reason: "Hướng dẫn chấm sẽ hiển thị sau khi cô giáo hoàn tất chấm bài tự luận.",
      };
    }
    return { canReveal: true, reason: null };
  }

  if (params.mode === "AFTER_GRADED") {
    if (params.gradingStatus === "PENDING_REVIEW") {
      return {
        canReveal: false,
        reason: "Đáp án và hướng dẫn chấm sẽ hiển thị sau khi cô giáo chấm xong bài.",
      };
    }
    return { canReveal: true, reason: null };
  }

  // AUTO (Mặc định an toàn):
  // 1) Đang chờ cô chấm tự luận -> chưa lộ barem
  if (params.hasEssay && params.gradingStatus === "PENDING_REVIEW") {
    return {
      canReveal: false,
      reason: "Hướng dẫn chấm & gợi ý đáp án sẽ mở sau khi cô giáo chấm xong bài tự luận.",
    };
  }
  // 2) Đề có lịch đóng và chưa qua giờ đóng -> chưa lộ đáp án cho bạn khác
  if (isBeforeClose) {
    return {
      canReveal: false,
      reason: "Đáp án chi tiết và lời giải sẽ tự động mở sau khi hết thời gian đóng đề.",
    };
  }
  // 3) Đề cho làm nhiều lần, chưa được cô chấm xong (trắc nghiệm) và vẫn còn lượt -> tránh nộp nháp lấy đáp án
  if (
    params.gradingStatus !== "GRADED" &&
    params.maxAttempts > 1 &&
    params.submittedCount < params.maxAttempts
  ) {
    return {
      canReveal: false,
      reason: `Bạn vẫn còn lượt làm lại (${params.submittedCount}/${params.maxAttempts}). Đáp án chi tiết sẽ mở sau khi hoàn thành đủ lượt.`,
    };
  }

  return { canReveal: true, reason: null };
}

/**
 * Quy đổi thang điểm thông minh:
 * - Đề Tự luận / Kết hợp có tổng điểm tối đa <= 10 (VD: bài Đọc hiểu 3đ, 4đ, hoặc đề 10đ): giữ nguyên điểm thực.
 * - Đề Trắc nghiệm thuần hoặc đề có tổng điểm tối đa > 10: quy đổi về thang 10.
 */
export function computeQuizScore(params: {
  earned: number;
  totalMax: number;
  hasEssay: boolean;
}): { score: number; scaleMax: number } {
  const { earned, totalMax, hasEssay } = params;
  if (totalMax <= 0) return { score: 0, scaleMax: 10 };

  if (hasEssay && totalMax <= 10) {
    return {
      score: Math.round(earned * 100) / 100,
      scaleMax: Math.round(totalMax * 100) / 100,
    };
  }

  return {
    score: Math.round(((earned / totalMax) * 10) * 10) / 10,
    scaleMax: 10,
  };
}

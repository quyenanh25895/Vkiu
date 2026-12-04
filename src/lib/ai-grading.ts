import { prisma } from "@/lib/prisma";

export interface AiQuestionDraft {
  questionId: string;
  suggestedScore: number;
  matchedPoints: string[];
  missingPoints: string[];
  comment: string;
}

export interface AiAttemptGradingDraft {
  generatedAt: string;
  rubricUsed: boolean;
  pdfReadFromDrive: boolean;
  suggestedTotalScore: number;
  scaleMax: number;
  overallFeedback: string;
  questions: AiQuestionDraft[];
}

export function getQuizRubricKey(quizId: string): string {
  return `QUIZ_RUBRIC_${quizId}`;
}

export function getAttemptAiDraftKey(attemptId: string): string {
  return `ATTEMPT_AI_DRAFT_${attemptId}`;
}

export async function getQuizRubric(quizId: string): Promise<string> {
  const row = await prisma.appSetting.findUnique({
    where: { key: getQuizRubricKey(quizId) },
    select: { value: true },
  });
  return row?.value ?? "";
}

export async function saveQuizRubric(quizId: string, rubricText: string): Promise<void> {
  const key = getQuizRubricKey(quizId);
  const trimmed = rubricText.trim();
  if (!trimmed) {
    await prisma.appSetting.deleteMany({ where: { key } });
    return;
  }
  await prisma.appSetting.upsert({
    where: { key },
    update: { value: trimmed },
    create: { key, value: trimmed },
  });
}

export async function getAttemptAiDraft(
  attemptId: string
): Promise<AiAttemptGradingDraft | null> {
  const row = await prisma.appSetting.findUnique({
    where: { key: getAttemptAiDraftKey(attemptId) },
    select: { value: true },
  });
  if (!row?.value) return null;
  try {
    return JSON.parse(row.value) as AiAttemptGradingDraft;
  } catch {
    return null;
  }
}

export async function saveAttemptAiDraft(
  attemptId: string,
  draft: AiAttemptGradingDraft
): Promise<void> {
  const key = getAttemptAiDraftKey(attemptId);
  await prisma.appSetting.upsert({
    where: { key },
    update: { value: JSON.stringify(draft) },
    create: { key, value: JSON.stringify(draft) },
  });
}

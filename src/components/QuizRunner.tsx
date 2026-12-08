"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import {
  getShuffledMcqOptions,
  shuffleQuestionsWithinSections,
} from "@/lib/quiz-shuffle";
import { formatScore, groupQuestionsBySection } from "@/lib/utils";
import {
  AlertCircle,
  BookOpenText,
  Camera,
  CheckCircle2,
  Clock,
  Cloud,
  ExternalLink,
  FileText,
  Link2,
  Loader2,
  RotateCcw,
  Send,
  Trash2,
  XCircle,
} from "lucide-react";

export interface PublicQuestion {
  id: string;
  order: number;
  sectionTitle?: string;
  sectionPassage?: string;
  questionType: string; // "MCQ" | "ESSAY"
  maxScore: number;
  contentMarkdown: string;
  imageUrl: string | null;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
}

export interface AttachedPdfFile {
  name: string;
  dataUrl: string;
}

export interface EssayAnswer {
  text?: string;
  fileUrl?: string;
  imageDataUrl?: string;
  imageDataUrls?: string[];
  pdfDataUrl?: string;
  pdfFiles?: AttachedPdfFile[];
  pdfFileNames?: string[];
  fileName?: string;
}

export type AnswerValue = "A" | "B" | "C" | "D" | EssayAnswer;

function getEssayImages(essay?: EssayAnswer | null): string[] {
  if (!essay) return [];
  const list: string[] = [];
  if (Array.isArray(essay.imageDataUrls)) {
    for (const img of essay.imageDataUrls) {
      if (typeof img === "string" && img.startsWith("data:image/")) {
        list.push(img);
      }
    }
  }
  if (
    essay.imageDataUrl &&
    essay.imageDataUrl.startsWith("data:image/") &&
    !list.includes(essay.imageDataUrl)
  ) {
    list.push(essay.imageDataUrl);
  }
  return list;
}

function getEssayPdfs(essay?: EssayAnswer | null): AttachedPdfFile[] {
  if (!essay) return [];
  const list: AttachedPdfFile[] = [];
  if (Array.isArray(essay.pdfFiles)) {
    for (const item of essay.pdfFiles) {
      if (
        item &&
        typeof item.dataUrl === "string" &&
        item.dataUrl.startsWith("data:application/pdf;base64,")
      ) {
        list.push({ name: item.name || "bai-lam.pdf", dataUrl: item.dataUrl });
      }
    }
  }
  if (
    essay.pdfDataUrl &&
    essay.pdfDataUrl.startsWith("data:application/pdf;base64,") &&
    !list.some((item) => item.dataUrl === essay.pdfDataUrl)
  ) {
    list.push({
      name: essay.fileName || "bai-lam.pdf",
      dataUrl: essay.pdfDataUrl,
    });
  }
  return list;
}

interface ReviewItem {
  questionId: string;
  questionType: string;
  maxScore: number;
  selectedOption: string | null;
  essayAnswer: EssayAnswer | null;
  correctOption: string;
  isCorrect: boolean | null;
  explanationMarkdown: string;
}

interface GradedResult {
  gradingStatus: string;
  submissionPdfUrl?: string;
  score: number;
  scaleMax?: number;
  correctCount: number;
  totalQuestions: number;
  mcqCount: number;
  essayCount: number;
  durationSeconds: number;
  lateLocked?: boolean;
  answersRevealed?: boolean;
  revealReason?: string | null;
  review: ReviewItem[];
}

interface ActiveAttemptInit {
  attemptId: string;
  remainingSeconds: number;
  answers: Record<string, AnswerValue>;
}

interface QuizRunnerProps {
  quizId: string;
  userId: string;
  durationMinutes: number;
  passageMarkdown?: string;
  questions: PublicQuestion[];
  canAttempt: boolean;
  blockReason?: string | null;
  activeAttempt?: ActiveAttemptInit | null;
  shuffleQuestions?: boolean;
  shuffleOptions?: boolean;
}

function countWords(text?: string): number {
  if (!text) return 0;
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function isQuestionAnswered(val?: AnswerValue): boolean {
  if (!val) return false;
  if (typeof val === "string") return true;
  return Boolean(
    (val.text && val.text.trim().length > 0) ||
      (val.fileUrl && val.fileUrl.trim().length > 0) ||
      getEssayImages(val).length > 0 ||
      getEssayPdfs(val).length > 0
  );
}

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Không đọc được file ảnh."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Tệp không phải là ảnh hợp lệ."));
      img.onload = () => {
        const maxWidth = 1024;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Trình duyệt không hỗ trợ nén ảnh."));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.62));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function QuizRunner({
  quizId,
  userId,
  durationMinutes,
  passageMarkdown = "",
  questions,
  canAttempt,
  blockReason,
  activeAttempt,
  shuffleQuestions = false,
  shuffleOptions = false,
}: QuizRunnerProps) {
  const storageKey = `quiz_draft_${quizId}_${userId}`;
  const totalSeconds = durationMinutes * 60;

  const [attemptId, setAttemptId] = useState<string | null>(
    activeAttempt?.attemptId ?? null
  );
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>(
    activeAttempt?.answers ?? {}
  );
  const [remainingSeconds, setRemainingSeconds] = useState(
    activeAttempt?.remainingSeconds ?? totalSeconds
  );
  const [starting, setStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "offline">("idle");
  const [isOffline, setIsOffline] = useState(false);
  const [restoredDraftNotice, setRestoredDraftNotice] = useState(false);
  const [tabSwitchCount, setTabSwitchCount] = useState(0);
  const [tabBannerDismissed, setTabBannerDismissed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [questionWarnings, setQuestionWarnings] = useState<Record<string, string>>({});
  const [result, setResult] = useState<GradedResult | null>(null);
  const [showPassage, setShowPassage] = useState(true);
  const [uploadingQId, setUploadingQId] = useState<string | null>(null);

  const autoSubmittedRef = useRef(false);
  const restoredAttemptIdRef = useRef<string | null>(null);
  const filePickerOpenedAtRef = useRef<number>(0);

  const shuffleSeed = attemptId ?? `${quizId}:${userId}`;
  const displayQuestions = useMemo(
    () => shuffleQuestionsWithinSections(questions, shuffleSeed, shuffleQuestions),
    [questions, shuffleSeed, shuffleQuestions]
  );
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const answersRef = useRef(answers);
  answersRef.current = answers;

  const started = attemptId !== null;
  const essayCount = questions.filter((q) => q.questionType === "ESSAY").length;
  const mcqCount = questions.filter((q) => q.questionType === "MCQ").length;

  const persistLightDraft = useCallback(
    (
      currentAttemptId: string,
      next: Record<string, AnswerValue>,
      unsynced = true
    ) => {
      try {
        const light: Record<string, AnswerValue> = {};
        for (const [k, v] of Object.entries(next)) {
          if (typeof v === "string") {
            light[k] = v;
          } else {
            light[k] = {
              text: v.text,
              fileUrl: v.fileUrl,
              fileName: v.fileName,
            };
          }
        }
        localStorage.setItem(
          storageKey,
          JSON.stringify({
            attemptId: currentAttemptId,
            answers: light,
            unsynced,
            updatedAt: Date.now(),
          })
        );
      } catch {
        // ignore quota
      }
    },
    [storageKey]
  );

  const scheduleServerAutosave = useCallback(
    (currentAttemptId: string, nextAnswers: Record<string, AnswerValue>) => {
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
      setSaveState("saving");
      autosaveTimerRef.current = setTimeout(async () => {
        try {
          // Khi lưu nháp chỉ gửi text + fileUrl + ảnh (không gửi PDF base64 lớn trong mỗi lần autosave)
          const lightAnswers: Record<string, AnswerValue> = {};
          for (const [k, v] of Object.entries(nextAnswers)) {
            if (typeof v === "string") {
              lightAnswers[k] = v;
            } else {
              lightAnswers[k] = {
                text: v.text,
                fileUrl: v.fileUrl,
                imageDataUrl: v.imageDataUrl,
                imageDataUrls: v.imageDataUrls,
                fileName: v.fileName,
              };
            }
          }
          const res = await fetch(`/api/quizzes/${quizId}/autosave`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ attemptId: currentAttemptId, answers: lightAnswers }),
          });
          if (res.ok) {
            setSaveState("saved");
            persistLightDraft(currentAttemptId, nextAnswers, false);
          } else {
            setSaveState("idle");
          }
        } catch {
          setSaveState("offline");
        }
      }, 2500);
    },
    [persistLightDraft, quizId]
  );

  useEffect(() => {
    return () => {
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    };
  }, []);

  // Khôi phục bài làm tạm lưu trong localStorage (nếu học sinh rớt mạng/F5 trước khi autosave kịp gửi lên server)
  useEffect(() => {
    if (!attemptId || result) return;
    if (restoredAttemptIdRef.current === attemptId) return;
    restoredAttemptIdRef.current = attemptId;

    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        attemptId?: unknown;
        unsynced?: unknown;
        answers?: Record<string, AnswerValue>;
      };
      if (parsed?.attemptId !== attemptId || !parsed.answers || typeof parsed.answers !== "object") {
        return;
      }

      const isUnsyncedLocal = parsed.unsynced === true;
      const validQIds = new Set(questions.map((q) => q.id));
      const base = answersRef.current;
      const merged: Record<string, AnswerValue> = { ...base };
      let changed = false;

      for (const [qId, localVal] of Object.entries(parsed.answers)) {
        if (!validQIds.has(qId) || !localVal) continue;
        const serverVal = base[qId];

        if (typeof localVal === "string") {
          if (
            ["A", "B", "C", "D"].includes(localVal) &&
            (typeof serverVal !== "string" ||
              (isUnsyncedLocal && serverVal !== localVal))
          ) {
            merged[qId] = localVal;
            changed = true;
          }
        } else if (typeof localVal === "object") {
          const serverEssay: EssayAnswer =
            typeof serverVal === "object" && serverVal !== null ? serverVal : {};
          const localText = typeof localVal.text === "string" ? localVal.text : "";
          const serverText = typeof serverEssay.text === "string" ? serverEssay.text : "";
          const localFileUrl = typeof localVal.fileUrl === "string" ? localVal.fileUrl : "";
          const serverFileUrl = typeof serverEssay.fileUrl === "string" ? serverEssay.fileUrl : "";

          const shouldTakeText =
            localText.trim().length > serverText.trim().length ||
            (isUnsyncedLocal && localText.trim().length > 0 && localText !== serverText);
          const shouldTakeUrl =
            localFileUrl.trim().length > 0 &&
            (serverFileUrl.trim().length === 0 ||
              (isUnsyncedLocal && localFileUrl !== serverFileUrl));

          if (shouldTakeText || shouldTakeUrl) {
            merged[qId] = {
              ...serverEssay,
              ...(shouldTakeText ? { text: localText } : {}),
              ...(shouldTakeUrl
                ? {
                    fileUrl: localFileUrl,
                    fileName:
                      typeof localVal.fileName === "string"
                        ? localVal.fileName
                        : serverEssay.fileName,
                  }
                : {}),
            };
            changed = true;
          }
        }
      }

      if (changed) {
        setAnswers(merged);
        setRestoredDraftNotice(true);
        scheduleServerAutosave(attemptId, merged);
      }
    } catch {
      // Bỏ qua nếu dữ liệu localStorage bị hỏng
    }
  }, [attemptId, questions, result, scheduleServerAutosave, storageKey]);

  // Theo dõi trạng thái mạng & tự đồng bộ lại bài làm ngay khi có mạng trở lại
  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsOffline(!navigator.onLine);

    const handleOffline = () => {
      setIsOffline(true);
      setSaveState("offline");
    };
    const handleOnline = () => {
      setIsOffline(false);
      if (attemptId && !result) {
        scheduleServerAutosave(attemptId, answersRef.current);
      }
    };

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, [attemptId, result, scheduleServerAutosave]);

  // Ghi nhận số lần rời tab làm bài (bỏ qua khi học sinh vừa mở Camera / chọn ảnh tự luận trên điện thoại)
  useEffect(() => {
    if (!started || result) return;
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        if (Date.now() - filePickerOpenedAtRef.current < 90_000) {
          return;
        }
        setTabSwitchCount((c) => c + 1);
        setTabBannerDismissed(false);
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [started, result]);

  // Cảnh báo nếu học sinh lỡ tay đóng tab/F5 khi đang làm bài
  useEffect(() => {
    if (!started || result || submitting) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [started, result, submitting]);

  const submitQuiz = useCallback(async () => {
    if (!attemptId || submitting || result) return;
    if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    setSubmitting(true);
    setError(null);

    try {
      const payloadStr = JSON.stringify({ attemptId, answers });
      if (payloadStr.length > 3_900_000) {
        setError(
          "Tổng dung lượng ảnh/PDF bài làm quá lớn (> 3.9 MB). Hãy xóa bớt ảnh thừa hoặc dán link Google Drive rồi bấm Nộp bài lại."
        );
        setSubmitting(false);
        return;
      }

      const res = await fetch(`/api/quizzes/${quizId}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payloadStr,
      });

      if (res.status === 413) {
        setError(
          "Tổng dung lượng ảnh/PDF bài làm vượt giới hạn máy chủ. Hãy giảm bớt số trang ảnh hoặc dán link Google Drive."
        );
        return;
      }

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể nộp bài.");
      } else {
        try {
          localStorage.removeItem(storageKey);
        } catch {
          // ignore
        }
        setResult(data);
        setAttemptId(null);
        setTabSwitchCount(0);
        setTabBannerDismissed(false);
        setRestoredDraftNotice(false);
        setQuestionWarnings({});
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch {
      setError(
        "Mất kết nối mạng! Bài làm đã được lưu tạm, hãy bấm Nộp bài lại khi có mạng."
      );
    } finally {
      setSubmitting(false);
    }
  }, [answers, attemptId, quizId, result, storageKey, submitting]);

  useEffect(() => {
    if (!started || result) return;
    if (remainingSeconds <= 0) {
      if (!autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        void submitQuiz();
      }
      return;
    }

    const timer = setInterval(() => {
      setRemainingSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [started, remainingSeconds, result, submitQuiz]);

  async function handleStart() {
    setStarting(true);
    setError(null);
    autoSubmittedRef.current = false;

    try {
      const res = await fetch(`/api/quizzes/${quizId}/start`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể bắt đầu bài tập.");
      } else {
        setResult(null);
        setAttemptId(data.attemptId);
        setAnswers(data.answers ?? {});
        setRemainingSeconds(data.remainingSeconds ?? totalSeconds);
        setSaveState("idle");
        setTabSwitchCount(0);
        setTabBannerDismissed(false);
        setRestoredDraftNotice(false);
        setQuestionWarnings({});
      }
    } catch {
      setError("Lỗi kết nối máy chủ. Vui lòng thử lại.");
    } finally {
      setStarting(false);
    }
  }

  function updateAnswer(questionId: string, value: AnswerValue) {
    if (!attemptId) return;
    setAnswers((prev) => {
      const next = { ...prev, [questionId]: value };
      persistLightDraft(attemptId, next);
      scheduleServerAutosave(attemptId, next);
      return next;
    });
  }

  function updateEssayField(
    questionId: string,
    patchOrUpdater:
      | Partial<EssayAnswer>
      | ((prevEssay: EssayAnswer) => Partial<EssayAnswer>)
  ) {
    if (!attemptId) return;
    setAnswers((prev) => {
      const current = prev[questionId];
      const base: EssayAnswer =
        typeof current === "object" && current !== null ? current : {};
      const patch =
        typeof patchOrUpdater === "function" ? patchOrUpdater(base) : patchOrUpdater;
      const next = { ...prev, [questionId]: { ...base, ...patch } };
      persistLightDraft(attemptId, next);
      scheduleServerAutosave(attemptId, next);
      return next;
    });
  }

  async function handleEssayFileChange(
    questionId: string,
    _questionLabel: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setError(null);
    setQuestionWarnings((prev) => {
      if (!prev[questionId]) return prev;
      const next = { ...prev };
      delete next[questionId];
      return next;
    });
    setUploadingQId(questionId);

    try {
      const warnings: string[] = [];
      const selectedPdfs = files.filter(
        (f) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf")
      );
      const selectedImages = files.filter((f) => f.type.startsWith("image/"));
      const unsupportedFiles = files.filter(
        (f) => !selectedPdfs.includes(f) && !selectedImages.includes(f)
      );

      if (unsupportedFiles.length > 0) {
        warnings.push(
          `Bỏ qua ${unsupportedFiles.length} tệp không hỗ trợ (${unsupportedFiles
            .map((f) => f.name)
            .join(", ")}). Chỉ hỗ trợ Ảnh (.jpg/.png) và PDF.`
        );
      }

      // Đọc từng file PDF hợp lệ (<= 2.5 MB) và chuẩn hóa prefix data:application/pdf;base64,
      const preparedPdfs: AttachedPdfFile[] = [];
      for (const pdfFile of selectedPdfs.slice(0, 4)) {
        if (pdfFile.size > 2.5 * 1024 * 1024) {
          warnings.push(
            `File "${pdfFile.name}" vượt quá 2.5 MB — hãy nén nhỏ hơn hoặc dán link Google Drive.`
          );
          continue;
        }
        try {
          const rawDataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onerror = () => reject(new Error(`Không đọc được file "${pdfFile.name}".`));
            reader.onload = () => resolve(String(reader.result));
            reader.readAsDataURL(pdfFile);
          });
          const commaIdx = rawDataUrl.indexOf(",");
          const base64Part = commaIdx >= 0 ? rawDataUrl.slice(commaIdx + 1).trim() : "";
          if (!base64Part) {
            warnings.push(`File "${pdfFile.name}" bị rỗng hoặc lỗi.`);
            continue;
          }
          preparedPdfs.push({
            name: pdfFile.name,
            dataUrl: `data:application/pdf;base64,${base64Part}`,
          });
        } catch {
          warnings.push(`Không đọc được file "${pdfFile.name}".`);
        }
      }

      // Nén từng file ảnh hợp lệ (bọc riêng từng file để 1 ảnh lỗi không làm hủy cả nhóm)
      const preparedImages: string[] = [];
      for (const imgFile of selectedImages.slice(0, 6)) {
        try {
          preparedImages.push(await compressImageToDataUrl(imgFile));
        } catch {
          warnings.push(`Không đọc được ảnh "${imgFile.name}".`);
        }
      }

      if (preparedPdfs.length > 0 || preparedImages.length > 0) {
        // Đọc state mới nhất qua answersRef sau các bước await để tránh stale closure
        const latestAnswers = answersRef.current;
        const currentRaw = latestAnswers[questionId];
        const currentEssay: EssayAnswer =
          typeof currentRaw === "object" && currentRaw !== null ? currentRaw : {};
        const existingPdfs = getEssayPdfs(currentEssay);
        const existingImgs = getEssayImages(currentEssay);

        const pdfSlots = Math.max(0, 4 - existingPdfs.length);
        const imgSlots = Math.max(0, 6 - existingImgs.length);

        if (selectedPdfs.length > pdfSlots) {
          warnings.push("Mỗi câu tự luận đính kèm tối đa 4 file PDF.");
        }
        if (selectedImages.length > imgSlots) {
          warnings.push("Mỗi câu tự luận đính kèm tối đa 6 trang ảnh.");
        }

        const pdfsToAdd = preparedPdfs.slice(0, pdfSlots);
        const imgsToAdd = preparedImages.slice(0, imgSlots);

        const candidatePdfs = [...existingPdfs, ...pdfsToAdd];
        const candidateImgs = [...existingImgs, ...imgsToAdd];
        const candidateAnswers = {
          ...latestAnswers,
          [questionId]: {
            ...currentEssay,
            pdfFiles: candidatePdfs.length > 0 ? candidatePdfs : undefined,
            pdfDataUrl: undefined,
            imageDataUrls: candidateImgs.length > 0 ? candidateImgs : undefined,
            imageDataUrl: undefined,
          },
        };
        const totalSize = JSON.stringify({ attemptId, answers: candidateAnswers }).length;

        if (totalSize > 3_850_000) {
          warnings.push(
            "Tổng dung lượng ảnh/PDF của cả bài vượt quá 3.8 MB. Hãy giảm bớt file hoặc dán link Google Drive."
          );
        } else if (pdfsToAdd.length > 0 || imgsToAdd.length > 0) {
          updateEssayField(questionId, (prevEssay) => {
            const curPdfs = getEssayPdfs(prevEssay);
            const curImgs = getEssayImages(prevEssay);
            const mergedPdfs = [...curPdfs, ...pdfsToAdd].slice(0, 4);
            const mergedImgs = [...curImgs, ...imgsToAdd].slice(0, 6);
            return {
              pdfFiles: mergedPdfs.length > 0 ? mergedPdfs : undefined,
              pdfDataUrl: undefined,
              imageDataUrls: mergedImgs.length > 0 ? mergedImgs : undefined,
              imageDataUrl: undefined,
            };
          });
        }
      }

      if (warnings.length > 0) {
        const msg = warnings.join(" ");
        setQuestionWarnings((prev) => ({ ...prev, [questionId]: msg }));
        setError(msg);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Không thể xử lý tệp bài làm.";
      setQuestionWarnings((prev) => ({ ...prev, [questionId]: msg }));
      setError(msg);
    } finally {
      setUploadingQId(null);
      e.target.value = "";
    }
  }

  function handleConfirmSubmit() {
    if (submitting) return;
    const unanswered = questions.length - answeredCount;
    const msg =
      unanswered > 0
        ? `Bạn mới trả lời ${answeredCount}/${questions.length} câu (còn ${unanswered} câu chưa làm).\n\nBạn có chắc chắn muốn nộp bài ngay bây giờ không?`
        : `Bạn đã trả lời đủ ${answeredCount}/${questions.length} câu.\n\nXác nhận nộp bài ngay bây giờ?`;
    if (!window.confirm(msg)) return;
    void submitQuiz();
  }

  const mins = Math.floor(remainingSeconds / 60);
  const secs = remainingSeconds % 60;
  const answeredCount = questions.filter((q) => isQuestionAnswered(answers[q.id])).length;

  // Màn hình kết quả sau khi nộp bài
  if (result) {
    const reviewMap = new Map(result.review.map((r) => [r.questionId, r]));
    const isPendingEssay = result.gradingStatus === "PENDING_REVIEW";
    const answersRevealed = result.answersRevealed !== false;
    const scaleMax = result.scaleMax ?? 10;

    return (
      <div className="space-y-6">
        <div className="bookplate-frame rounded-3xl border-[#244F44]/35 bg-[#F2F7F5] p-6 text-center sm:p-9">
          <CheckCircle2 className="mx-auto h-12 w-12 text-[#244F44]" aria-hidden="true" />
          <h2 className="font-display mt-3 text-3xl font-bold text-[#1C1917]">
            {isPendingEssay ? "Đã nộp bài thành công!" : "Đã chấm điểm xong!"}
          </h2>

          {isPendingEssay ? (
            <div className="mt-2.5 space-y-1.5">
              <p className="inline-block rounded-full border border-amber-300/60 bg-amber-50 px-3.5 py-1 text-xs font-bold text-amber-900">
                Đang chờ cô giáo chấm phần Tự luận ({result.essayCount} câu)
              </p>
              {result.mcqCount > 0 && (
                <p className="text-sm text-[#44403C]">
                  Phần Trắc nghiệm đúng{" "}
                  <strong>
                    {result.correctCount}/{result.mcqCount}
                  </strong>{" "}
                  câu. Điểm tổng sẽ hiển thị sau khi cô chấm xong phần tự luận.
                </p>
              )}
            </div>
          ) : (
            <>
              <p className="font-display mt-2 text-3xl font-bold text-[#8F2D22] sm:text-5xl">
                {formatScore(result.score)} / {scaleMax} điểm
              </p>
              <p className="mt-1 text-sm text-[#44403C]">
                Đúng <strong>{result.correctCount}/{result.totalQuestions}</strong> câu hỏi
              </p>
            </>
          )}

          {result.submissionPdfUrl && (
            <div className="mt-5">
              <a
                href={result.submissionPdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] max-w-full items-center justify-center gap-2 rounded-xl bg-[#244F44] px-4 py-2.5 text-center text-sm font-semibold text-[#FFFDF9] shadow-xs transition-colors hover:bg-[#1B3D34] sm:px-5"
              >
                <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Xem file PDF bài làm tổng hợp (Google Drive)</span>
              </a>
            </div>
          )}

          {result.lateLocked && (
            <p className="mt-2.5 text-xs text-amber-800">
              Bài nộp quá thời gian quy định nên hệ thống đã chốt trên bản lưu nháp trước khi hết giờ.
            </p>
          )}
          {!answersRevealed && result.revealReason && (
            <p className="mx-auto mt-3 max-w-xl rounded-xl border border-amber-300/70 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900">
              {result.revealReason}
            </p>
          )}
          {canAttempt && (
            <button
              type="button"
              onClick={() => void handleStart()}
              disabled={starting}
              className="mt-5 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl bg-[#8F2D22] px-5 py-2.5 text-sm font-semibold text-[#FFFDF9] transition-colors hover:bg-[#732219] disabled:opacity-60"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" /> Làm lại bài tập này
            </button>
          )}
        </div>

        <div className="space-y-4">
          <h3 className="font-display text-2xl font-bold text-[#1C1917]">
            {answersRevealed
              ? "Bài làm của bạn & Gợi ý đáp án / Hướng dẫn chấm"
              : "Bài làm đã nộp của bạn"}
          </h3>
          {questions.map((q, idx) => {
            const rev = reviewMap.get(q.id);
            const revImages = getEssayImages(rev?.essayAnswer);
            return (
              <div
                key={q.id}
                className="editorial-card rounded-2xl p-5 sm:p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md border border-[#E5DCCB] bg-[#F7F1E5] px-2.5 py-1 text-xs font-bold text-[#8F2D22]">
                      Câu {idx + 1}
                    </span>
                    <span className="text-xs font-medium text-[#57534E]">
                      ({q.maxScore} điểm)
                    </span>
                  </div>
                  {q.questionType === "MCQ" ? (
                    !answersRevealed ? (
                      <span className="rounded-full border border-[#E5DCCB] bg-[#F7F1E5] px-2.5 py-0.5 text-xs font-semibold text-[#57534E]">
                        Đã ghi nhận ({rev?.selectedOption ?? "Chưa chọn"})
                      </span>
                    ) : rev?.isCorrect ? (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-[#244F44]">
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Chính xác
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-red-700">
                        <XCircle className="h-4 w-4" aria-hidden="true" /> Chưa đúng (Đáp án: {rev?.correctOption})
                      </span>
                    )
                  ) : (
                    <span className="rounded-full border border-amber-300/60 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                      Tự luận — Chờ cô chấm
                    </span>
                  )}
                </div>

                <div className="mt-2.5 text-sm sm:text-base">
                  <MarkdownRenderer content={q.contentMarkdown} />
                </div>

                {q.questionType === "MCQ" ? (
                  <div className="mt-3 space-y-2">
                    {[
                      { key: "A", text: q.optionA },
                      { key: "B", text: q.optionB },
                      { key: "C", text: q.optionC },
                      { key: "D", text: q.optionD },
                    ].map((opt) => {
                      const isCorrectOpt = answersRevealed && rev?.correctOption === opt.key;
                      const isPickedWrong =
                        answersRevealed &&
                        rev?.selectedOption === opt.key &&
                        !rev?.isCorrect;
                      const isPickedHidden =
                        !answersRevealed && rev?.selectedOption === opt.key;
                      let cls = "border-[#E5DCCB] bg-[#F7F1E5] text-[#292524]";
                      if (isCorrectOpt) {
                        cls = "border-[#244F44] bg-[#EAF2EF] font-semibold text-[#1C1917]";
                      } else if (isPickedWrong) {
                        cls = "border-red-300 bg-red-50 text-red-800";
                      } else if (isPickedHidden) {
                        cls = "border-[#8F2D22] bg-[#8F2D22]/8 font-semibold text-[#1C1917]";
                      }
                      return (
                        <div key={opt.key} className={`rounded-xl border px-3.5 py-2.5 text-sm ${cls}`}>
                          <span className="font-bold">{opt.key}.</span> {opt.text}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="mt-3 space-y-2 rounded-xl border border-[#E5DCCB] bg-[#F7F1E5] p-3.5 text-sm">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#57534E]">
                      Bài làm đã nộp của bạn:
                    </p>
                    {rev?.essayAnswer?.text ? (
                      <p className="whitespace-pre-wrap break-words leading-relaxed text-[#1C1917]">
                        {rev.essayAnswer.text}
                      </p>
                    ) : (
                      <p className="text-xs italic text-[#78716C]">(Không nhập văn bản)</p>
                    )}
                    {rev?.essayAnswer?.fileUrl && (
                      <a
                        href={rev.essayAnswer.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#244F44] hover:underline"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        Mở link file đáp án đã đính kèm
                      </a>
                    )}
                    {rev?.essayAnswer?.pdfFileNames && rev.essayAnswer.pdfFileNames.length > 0 && (
                      <div className="space-y-1">
                        {rev.essayAnswer.pdfFileNames.map((pdfName, pIdx) => (
                          <p key={pIdx} className="break-all text-xs font-semibold text-[#244F44]">
                            📄 Đã nộp file PDF: {pdfName}
                          </p>
                        ))}
                      </div>
                    )}
                    {revImages.length > 0 && (
                      <div className="mt-2 grid gap-3 sm:grid-cols-2">
                        {revImages.map((src, imgIdx) => (
                          <div key={imgIdx} className="space-y-1">
                            {revImages.length > 1 && (
                              <p className="text-[11px] font-semibold text-[#57534E]">
                                Trang {imgIdx + 1}
                              </p>
                            )}
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={src}
                              alt={`Ảnh bài làm trang ${imgIdx + 1}`}
                              className="max-h-72 rounded-xl border border-[#D3C5AE] object-contain"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {answersRevealed && rev?.explanationMarkdown && (
                  <div className="mt-3.5 rounded-xl border border-[#244F44]/25 bg-[#EAF2EF]/70 p-4 text-sm">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#244F44]">
                      {q.questionType === "ESSAY"
                        ? "Hướng dẫn chấm / Gợi ý đáp án"
                        : "Lời giải chi tiết"}
                    </p>
                    <MarkdownRenderer content={rev.explanationMarkdown} className="mt-1.5 text-sm" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Màn hình chờ trước khi bắt đầu
  if (!started) {
    return (
      <div className="bookplate-frame rounded-3xl p-5 text-center sm:p-11">
        <span className="mx-auto flex h-13 w-13 items-center justify-center rounded-2xl bg-[#8F2D22] text-[#FFFDF9] shadow-sm ring-1 ring-[#B8925A]/50">
          <Clock className="h-6 w-6" aria-hidden="true" />
        </span>
        <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8F2D22]">
          Phòng Thi Trực Tuyến
        </p>
        <h2 className="font-display mt-1.5 text-3xl font-bold text-[#1C1917]">
          Sẵn sàng làm bài?
        </h2>
        <div className="editorial-divider mx-auto my-3 max-w-[140px]">
          <span className="text-xs" aria-hidden="true">✦</span>
        </div>
        <p className="mx-auto max-w-lg text-sm leading-relaxed text-[#57534E]">
          Đề gồm <strong className="text-[#1C1917]">{questions.length} câu hỏi</strong>
          {essayCount > 0 && mcqCount > 0
            ? ` (${essayCount} câu Tự luận/Đọc hiểu & ${mcqCount} câu Trắc nghiệm)`
            : essayCount > 0
            ? ` (Đọc hiểu & Tự luận — hỗ trợ viết bài trực tiếp hoặc gửi ảnh/PDF bài làm)`
            : ` (Trắc nghiệm)`}
          , thời gian <strong className="text-[#1C1917]">{durationMinutes} phút</strong>. Hệ thống tự lưu nháp liên tục.
        </p>

        {error && (
          <p className="mt-4 inline-flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">
            <AlertCircle className="h-4 w-4" aria-hidden="true" /> {error}
          </p>
        )}

        {!canAttempt || questions.length === 0 ? (
          <p className="mt-5 inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm font-medium text-amber-800">
            <AlertCircle className="h-4 w-4" aria-hidden="true" />
            {questions.length === 0
              ? "Đề này hiện chưa có câu hỏi nào."
              : blockReason || "Bạn không thể làm thêm lượt mới cho đề này."}
          </p>
        ) : (
          <div className="mt-7">
            <button
              type="button"
              onClick={() => void handleStart()}
              disabled={starting}
              className="inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-xl bg-[#8F2D22] px-7 py-3.5 text-base font-semibold text-[#FFFDF9] shadow-sm transition-colors hover:bg-[#732219] disabled:opacity-60"
            >
              {starting ? "Đang khởi tạo phiên làm bài..." : "Bắt đầu tính giờ làm bài"}
            </button>
          </div>
        )}
      </div>
    );
  }

  // Màn hình đang làm bài
  return (
    <div className="space-y-5">
      {/* Thanh đếm ngược cố định */}
      <div className="sticky top-[64px] z-30 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#D3C5AE] bg-[#FFFDF9]/95 px-3 py-2.5 shadow-sm backdrop-blur-md sm:top-[68px] sm:gap-3 sm:px-4 sm:py-3">
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <Clock
            className={`h-4 w-4 sm:h-5 sm:w-5 ${
              remainingSeconds <= 60 ? "animate-pulse text-red-600" : "text-[#8F2D22]"
            }`}
            aria-hidden="true"
          />
          <span
            className={`font-mono text-base font-bold tracking-tight sm:text-lg ${
              remainingSeconds <= 60 ? "text-red-600" : "text-[#1C1917]"
            }`}
          >
            {mins.toString().padStart(2, "0")}:{secs.toString().padStart(2, "0")}
          </span>
        </div>

        <div className="flex min-w-0 items-center gap-2 text-xs font-semibold text-[#57534E] sm:gap-3">
          <span className="whitespace-nowrap">
            <span className="hidden min-[380px]:inline">Đã làm: </span>
            <strong className="text-[#244F44]">{answeredCount}</strong>/{questions.length}
          </span>
          {isOffline || saveState === "offline" ? (
            <span className="inline-flex flex-wrap items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
              <span>{isOffline ? "Mất mạng" : "Chưa đồng bộ"}</span>
              {!isOffline && attemptId && (
                <button
                  type="button"
                  onClick={() => scheduleServerAutosave(attemptId, answersRef.current)}
                  className="underline hover:text-[#8F2D22]"
                >
                  Thử lại
                </button>
              )}
            </span>
          ) : saveState === "saving" ? (
            <span className="hidden text-[#78716C] sm:inline">Đang lưu nháp...</span>
          ) : saveState === "saved" ? (
            <span className="hidden items-center gap-1 text-[#244F44] sm:inline-flex">
              <Cloud className="h-3.5 w-3.5" aria-hidden="true" /> Đã lưu
            </span>
          ) : null}
        </div>

        <button
          type="button"
          onClick={handleConfirmSubmit}
          disabled={submitting}
          className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#244F44] px-4 py-2 text-xs font-semibold text-[#FFFDF9] transition-colors hover:bg-[#1B3D34] disabled:opacity-60 sm:text-sm"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          {submitting ? "Đang nộp..." : "Nộp bài"}
        </button>
      </div>

      {restoredDraftNotice && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900"
        >
          <span>
            Đã tự động khôi phục nội dung làm bài tạm lưu trên máy của bạn và đang đồng bộ lại lên hệ thống.
          </span>
          <button
            type="button"
            onClick={() => setRestoredDraftNotice(false)}
            className="shrink-0 font-bold text-emerald-800 hover:underline"
          >
            Đã hiểu
          </button>
        </div>
      )}

      {tabSwitchCount > 0 && !tabBannerDismissed && (
        <div
          role="status"
          className="flex items-start justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-xs font-medium text-amber-900"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <span>
              Lưu ý: Bạn vừa rời khỏi màn hình làm bài ({tabSwitchCount} lần). Hãy giữ nguyên trang này để tránh gián đoạn kết nối và giữ tính trung thực khi làm bài.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setTabBannerDismissed(true)}
            className="shrink-0 font-bold text-amber-800 hover:underline"
          >
            Ẩn
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Khung Ngữ liệu Đọc hiểu chung */}
      {passageMarkdown.trim() && (
        <section className="editorial-card rounded-2xl border-l-4 border-l-[#8F2D22] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 border-b border-[#E5DCCB] pb-3">
            <h2 className="font-display flex min-w-0 items-center gap-2 text-xl font-bold text-[#8F2D22]">
              <BookOpenText className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>Ngữ liệu Đọc hiểu</span>
            </h2>
            <button
              type="button"
              onClick={() => setShowPassage((p) => !p)}
              className="min-h-[36px] shrink-0 cursor-pointer whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold text-[#57534E] transition-colors hover:bg-[#F7F1E5] hover:text-[#1C1917]"
            >
              {showPassage ? "Thu gọn" : "Mở rộng"}
            </button>
          </div>
          {showPassage && (
            <div className="mt-3.5 text-sm sm:text-base">
              <MarkdownRenderer content={passageMarkdown} />
            </div>
          )}
        </section>
      )}

      {/* Danh sách câu hỏi — gói chung theo từng phần/đề cùng ngữ liệu riêng */}
      <div className="space-y-6">
        {groupQuestionsBySection(displayQuestions).map((group, gIdx) => (
          <div
            key={gIdx}
            className={`space-y-4 ${
              group.sectionTitle || group.sectionPassage
                ? "editorial-card rounded-3xl border-[#D3C5AE] p-3 sm:p-6"
                : ""
            }`}
          >
            {(group.sectionTitle || group.sectionPassage) && (
              <div className="rounded-2xl border border-[#E5DCCB] border-l-4 border-l-[#8F2D22] bg-[#FAF4E8] p-3.5 sm:p-5">
                {group.sectionTitle && (
                  <h2 className="font-display flex items-center gap-2 text-xl font-bold text-[#8F2D22]">
                    <BookOpenText className="h-5 w-5 shrink-0" aria-hidden="true" />
                    {group.sectionTitle}
                  </h2>
                )}
                {group.sectionPassage && (
                  <div className="mt-3 text-sm sm:text-base">
                    <MarkdownRenderer content={group.sectionPassage} />
                  </div>
                )}
              </div>
            )}

            {group.items.map(({ question: q, globalIndex }, localIdx) => {
              const val = answers[q.id];
              const essayVal: EssayAnswer =
                typeof val === "object" && val !== null ? val : {};
              const essayImages = getEssayImages(essayVal);
              const essayPdfs = getEssayPdfs(essayVal);
              const qWarn = questionWarnings[q.id];

              return (
                <section
                  key={q.id}
                  id={`cau-${globalIndex + 1}`}
                  className="editorial-card rounded-2xl p-3.5 sm:p-6"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md border border-[#E5DCCB] bg-[#F7F1E5] px-2.5 py-1 text-xs font-bold text-[#8F2D22]">
                      Câu {group.sectionTitle ? localIdx + 1 : globalIndex + 1}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        q.questionType === "ESSAY"
                          ? "border border-amber-300/60 bg-amber-50 text-amber-900"
                          : "border border-[#244F44]/20 bg-[#EAF2EF] text-[#244F44]"
                      }`}
                    >
                      {q.questionType === "ESSAY" ? "Tự luận / Đọc hiểu" : "Trắc nghiệm"}
                    </span>
                    <span className="text-xs font-medium text-[#57534E]">
                      ({q.maxScore} điểm)
                    </span>
                  </div>

                  <div className="mt-3 text-base">
                    <MarkdownRenderer content={q.contentMarkdown} />
                  </div>

                  {q.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={q.imageUrl}
                      alt={`Hình minh họa câu ${globalIndex + 1}`}
                      className="mt-3 max-h-60 rounded-xl border border-[#E5DCCB] object-contain"
                    />
                  )}

                  {q.questionType === "MCQ" ? (
                    <div className="mt-4 space-y-2.5">
                      {getShuffledMcqOptions(q, shuffleSeed, shuffleOptions).map((opt) => {
                        const isSelected = val === opt.canonicalKey;
                        return (
                          <button
                            key={opt.canonicalKey}
                            type="button"
                            onClick={() => updateAnswer(q.id, opt.canonicalKey)}
                            className={`flex min-h-[52px] w-full cursor-pointer items-start gap-3 rounded-xl border-2 px-4 py-3.5 text-left text-sm transition-all sm:text-base ${
                              isSelected
                                ? "border-[#8F2D22] bg-[#8F2D22]/8 font-semibold text-[#1C1917]"
                                : "border-[#E5DCCB] bg-[#F7F1E5]/70 text-[#292524] hover:border-[#B8925A] hover:bg-[#F7F1E5]"
                            }`}
                          >
                            <span
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                                isSelected
                                  ? "bg-[#8F2D22] text-[#FFFDF9]"
                                  : "border border-[#D3C5AE] bg-[#FFFDF9] text-[#57534E]"
                              }`}
                            >
                              {opt.displayLabel}
                            </span>
                            <span className="min-w-0 break-words pt-0.5 leading-snug">{opt.text}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="mt-4 space-y-3">
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#57534E]">
                          <span className="inline-flex items-center gap-1 font-semibold text-[#292524]">
                            <FileText className="h-3.5 w-3.5 shrink-0 text-[#8F2D22]" aria-hidden="true" />
                            Viết câu trả lời / bài làm trực tiếp
                          </span>
                          <span className="shrink-0 whitespace-nowrap font-mono text-[11px]">
                            {countWords(essayVal.text)} từ
                          </span>
                        </div>
                        <textarea
                          rows={q.maxScore >= 2 ? 7 : 4}
                          value={essayVal.text ?? ""}
                          onChange={(e) => updateEssayField(q.id, { text: e.target.value })}
                          placeholder="Nhập câu trả lời của bạn tại đây..."
                          className="mt-1.5 w-full rounded-xl border border-[#D3C5AE] bg-[#FAF6EE] p-3.5 text-base leading-relaxed text-[#1C1917] placeholder:text-[#8C837A] transition-colors focus:border-[#8F2D22] focus:bg-[#FFFDF9] focus:outline-none sm:text-sm"
                        />
                      </div>

                      <div className="space-y-2.5 rounded-xl border border-dashed border-[#D3C5AE] bg-[#F7F1E5]/80 p-3 sm:p-3.5">
                        <p className="text-xs font-semibold text-[#44403C]">
                          Hoặc nộp bài viết tay / file đáp án (chọn được nhiều ảnh — tối đa 6 trang/câu và nhiều file PDF — tối đa 4 file/câu):
                        </p>
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <label className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#244F44] px-3.5 py-2 text-xs font-semibold text-[#FFFDF9] transition-colors hover:bg-[#1B3D34]">
                            {uploadingQId === q.id ? (
                              <>
                                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                                Đang xử lý file...
                              </>
                            ) : (
                              <>
                                <Camera className="h-4 w-4" aria-hidden="true" />
                                {essayImages.length > 0 || essayPdfs.length > 0
                                  ? `Thêm ảnh (${essayImages.length}/6) / PDF (${essayPdfs.length}/4)`
                                  : "Chụp ảnh / Tải nhiều ảnh, PDF"}
                              </>
                            )}
                            <input
                              type="file"
                              accept="image/*,.pdf"
                              multiple
                              disabled={uploadingQId !== null}
                              onClick={() => {
                                filePickerOpenedAtRef.current = Date.now();
                              }}
                              onChange={(e) =>
                                void handleEssayFileChange(
                                  q.id,
                                  String(group.sectionTitle ? localIdx + 1 : globalIndex + 1),
                                  e
                                )
                              }
                              className="hidden"
                            />
                          </label>

                          <div className="relative min-w-0 flex-1">
                            <Link2 className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#78716C]" aria-hidden="true" />
                            <input
                              type="url"
                              value={essayVal.fileUrl ?? ""}
                              onChange={(e) =>
                                updateEssayField(q.id, { fileUrl: e.target.value })
                              }
                              placeholder="Hoặc dán link Google Drive / Docs bài làm..."
                              className="min-h-[42px] w-full rounded-xl border border-[#D3C5AE] bg-[#FFFDF9] py-2 pl-8 pr-3 text-base text-[#1C1917] focus:border-[#244F44] focus:outline-none sm:text-xs"
                            />
                          </div>
                        </div>

                        {qWarn && (
                          <div
                            role="alert"
                            className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
                          >
                            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>{qWarn}</span>
                          </div>
                        )}

                        {essayPdfs.length > 0 && (
                          <div className="space-y-1.5">
                            {essayPdfs.map((pdfItem, pdfIdx) => (
                              <div
                                key={`${pdfItem.name}-${pdfIdx}`}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#244F44]/25 bg-[#EAF2EF] px-3 py-2 text-xs text-[#244F44]"
                              >
                                <span className="min-w-0 break-all font-semibold">
                                  📄 PDF {essayPdfs.length > 1 ? `${pdfIdx + 1}/${essayPdfs.length}` : ""}:{" "}
                                  {pdfItem.name} (sẽ gộp chung vào 1 file PDF khi nộp bài)
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    updateEssayField(q.id, (prevEssay) => {
                                      const nextPdfs = getEssayPdfs(prevEssay).filter(
                                        (_, i) => i !== pdfIdx
                                      );
                                      return {
                                        pdfFiles: nextPdfs.length > 0 ? nextPdfs : undefined,
                                        pdfDataUrl: undefined,
                                      };
                                    });
                                  }}
                                  className="cursor-pointer font-semibold text-red-700 hover:underline"
                                >
                                  Gỡ bỏ
                                </button>
                              </div>
                            ))}
                          </div>
                        )}

                        {essayVal.fileUrl && essayImages.length === 0 && essayPdfs.length === 0 && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#244F44]/25 bg-[#EAF2EF] px-3 py-2 text-xs text-[#244F44]">
                            <a
                              href={essayVal.fileUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-w-0 items-center gap-1.5 break-all font-semibold hover:underline"
                            >
                              <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span className="break-all">
                                Đã đính kèm: {essayVal.fileName || "File bài làm trên Google Drive"}
                              </span>
                            </a>
                            <button
                              type="button"
                              onClick={() =>
                                updateEssayField(q.id, {
                                  fileUrl: "",
                                  fileName: undefined,
                                })
                              }
                              className="cursor-pointer font-semibold text-red-700 hover:underline"
                            >
                              Gỡ bỏ
                            </button>
                          </div>
                        )}

                        {essayImages.length > 0 && (
                          <div className="grid gap-3 sm:grid-cols-2">
                            {essayImages.map((imgSrc, imgIdx) => (
                              <div
                                key={imgIdx}
                                className="relative overflow-hidden rounded-xl border border-[#D3C5AE] bg-[#FFFDF9] p-1.5"
                              >
                                <span className="absolute left-2.5 top-2.5 rounded-md bg-[#1C1917]/80 px-2 py-0.5 text-[10px] font-semibold text-white">
                                  Trang {imgIdx + 1}/{essayImages.length}
                                </span>
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={imgSrc}
                                  alt={`Ảnh bài làm trang ${imgIdx + 1}`}
                                  className="max-h-56 w-full rounded-lg object-contain"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    updateEssayField(q.id, (prevEssay) => {
                                      const nextImgs = getEssayImages(prevEssay).filter(
                                        (_, i) => i !== imgIdx
                                      );
                                      return {
                                        imageDataUrls:
                                          nextImgs.length > 0 ? nextImgs : undefined,
                                        imageDataUrl: undefined,
                                      };
                                    });
                                  }}
                                  title="Xóa trang ảnh này"
                                  className="absolute right-2.5 top-2.5 inline-flex cursor-pointer items-center gap-1 rounded-lg bg-red-600/90 px-2 py-1 text-[11px] font-semibold text-white hover:bg-red-700"
                                >
                                  <Trash2 className="h-3 w-3" aria-hidden="true" /> Xóa
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        ))}
      </div>

      <div className="flex justify-center pb-6">
        <button
          type="button"
          onClick={handleConfirmSubmit}
          disabled={submitting}
          className="inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#8F2D22] px-7 py-4 text-base font-bold text-[#FFFDF9] shadow-sm transition-colors hover:bg-[#732219] disabled:opacity-60 sm:w-auto sm:min-w-64"
        >
          <Send className="h-5 w-5" aria-hidden="true" />
          {submitting
            ? "Đang nộp bài..."
            : `Hoàn thành & Nộp bài (${answeredCount}/${questions.length})`}
        </button>
      </div>
    </div>
  );
}

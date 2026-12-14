"use server";

import bcrypt from "bcryptjs";
import Papa from "papaparse";
import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireTeacher } from "@/lib/auth-guard";
import { extractDriveFileId } from "@/lib/gdrive";
import { parseBulkQuestionsText } from "@/lib/question-parser";
import {
  computeQuizScore,
  getQuizRevealSettingKey,
  getQuizShuffleSettingKey,
} from "@/lib/quiz-access";
import { normalizeDmcaBadgeUrl } from "@/lib/site-settings";
import { getAttemptAiDraftKey, getQuizRubricKey } from "@/lib/ai-grading";
import {
  filterPlayableMcqQuestions,
  generateUniquePinCode,
  normalizeTeamNames,
} from "@/lib/game";
import {
  MAX_PAIR_DECK_ITEMS,
  MAX_POEM_FILL_ITEMS,
  MIN_PAIR_DECK_ITEMS,
  MIN_POEM_FILL_ITEMS,
  parsePairDeckItems,
  parsePoemFillDeckItems,
  sanitizePairItems,
  sanitizePoemFillItems,
} from "@/lib/game-deck";
import { MILLIONAIRE_MIN_QUESTIONS } from "@/lib/game-millionaire";
import { invalidateCache } from "@/lib/cache";

// ============ ZOD SCHEMAS ============

const idSchema = z.string().min(1);

const classGroupSchema = z.object({
  name: z.string().trim().min(2).max(120),
  gradeLevel: z.string().trim().max(10).default(""),
  classCode: z.string().trim().max(30).default(""),
  description: z.string().trim().max(500).default(""),
  schedule: z.string().trim().max(150).default(""),
});

const createStudentSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  username: z.string().trim().toLowerCase().min(3).max(50),
  email: z.string().trim().email().optional().or(z.literal("")),
  password: z.string().trim().min(4).max(100),
  classGroupId: z.string().trim().optional().or(z.literal("")),
});

const courseSchema = z.object({
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(1000).default(""),
  order: z.coerce.number().int().min(0).default(0),
  isPublic: z.boolean().default(false),
  targetGrade: z.string().trim().max(10).default(""),
  classGroupId: z.string().trim().optional().or(z.literal("")),
});

const lessonSchema = z.object({
  courseId: z.string().min(1),
  title: z.string().trim().min(2).max(200),
  order: z.coerce.number().int().min(0).default(0),
  youtubeUrl: z.string().trim().optional().or(z.literal("")),
  summaryMarkdown: z.string().trim().max(20000).default(""),
  isPublic: z.boolean().default(false),
});

const materialSchema = z.object({
  title: z.string().trim().min(2).max(200),
  category: z.enum(["LESSON_PLAN", "WORKSHEET", "ANSWER_KEY", "MOCK_EXAM"]).default("WORKSHEET"),
  driveUrl: z.string().trim().min(5),
  description: z.string().trim().max(1000).default(""),
  lessonId: z.string().trim().optional().or(z.literal("")),
  isPublic: z.boolean().default(false),
  targetGrade: z.string().trim().max(10).default(""),
  classGroupId: z.string().trim().optional().or(z.literal("")),
});

const quizSchema = z.object({
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(1000).default(""),
  examType: z.enum(["MCQ", "ESSAY", "MIXED"]).default("MIXED"),
  passageMarkdown: z.string().trim().max(30000).default(""),
  courseId: z.string().trim().optional().or(z.literal("")),
  targetGrade: z.string().trim().max(10).default(""),
  classGroupId: z.string().trim().optional().or(z.literal("")),
  durationMinutes: z.coerce.number().int().min(1).max(300).default(45),
  maxAttempts: z.coerce.number().int().min(1).max(50).default(3),
  openAt: z.string().trim().optional().or(z.literal("")),
  closeAt: z.string().trim().optional().or(z.literal("")),
});

const questionSchema = z.object({
  quizId: z.string().min(1),
  questionType: z.enum(["MCQ", "ESSAY"]).default("MCQ"),
  maxScore: z.coerce.number().min(0.25).max(10).default(1),
  contentMarkdown: z.string().trim().min(2),
  imageUrl: z.string().trim().url().optional().or(z.literal("")),
  optionA: z.string().trim().default(""),
  optionB: z.string().trim().default(""),
  optionC: z.string().trim().default(""),
  optionD: z.string().trim().default(""),
  correctOption: z.enum(["A", "B", "C", "D", ""]).default(""),
  explanationMarkdown: z.string().trim().default(""),
});

const announcementSchema = z.object({
  title: z.string().trim().min(2).max(200),
  content: z.string().trim().min(2).max(3000),
  scheduleTag: z.string().trim().max(120).default(""),
  isPublic: z.boolean().default(true),
  isPinned: z.boolean().default(false),
});

function isPrismaUniqueError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === "P2002"
  );
}

// ============ PHÂN LỚP & HỌC SINH ============

export async function createClassGroup(formData: FormData) {
  await requireTeacher();
  const parsed = classGroupSchema.safeParse({
    name: formData.get("name"),
    gradeLevel: formData.get("gradeLevel") ?? "",
    classCode: formData.get("classCode") ?? "",
    description: formData.get("description") ?? "",
    schedule: formData.get("schedule") ?? "",
  });
  if (!parsed.success) {
    return { ok: false, error: "Tên lớp phải có ít nhất 2 ký tự." };
  }

  try {
    await prisma.classGroup.create({ data: parsed.data });
  } catch (err) {
    if (isPrismaUniqueError(err)) {
      return { ok: false, error: "Tên lớp này đã tồn tại. Vui lòng chọn tên khác." };
    }
    throw err;
  }
  revalidatePath("/quan-tri/hoc-sinh");
  revalidatePath("/quan-tri/chuyen-de");
  revalidatePath("/quan-tri/de-thi");
  revalidatePath("/");
  return { ok: true, message: `Đã tạo lớp "${parsed.data.name}" thành công!` };
}

export async function deleteClassGroup(formData: FormData) {
  await requireTeacher();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return { ok: false, error: "Không xác định được lớp cần xóa." };
  await prisma.classGroup.delete({ where: { id: id.data } });
  revalidatePath("/quan-tri/hoc-sinh");
  revalidatePath("/");
  return { ok: true, message: "Đã xóa lớp học thành công." };
}

export async function createStudent(formData: FormData) {
  await requireTeacher();
  const parsed = createStudentSchema.safeParse({
    fullName: formData.get("fullName"),
    username: formData.get("username"),
    email: formData.get("email") ?? "",
    password: formData.get("password"),
    classGroupId: formData.get("classGroupId") ?? "",
  });
  if (!parsed.success) {
    return {
      ok: false,
      error:
        "Vui lòng nhập đủ họ tên (≥2 ký tự), tên đăng nhập (≥3 ký tự, không dấu/khoảng trắng) và mật khẩu (≥4 ký tự).",
    };
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 10);
  try {
    await prisma.user.create({
      data: {
        fullName: parsed.data.fullName,
        username: parsed.data.username,
        email: parsed.data.email || null,
        passwordHash,
        role: "STUDENT",
        isActive: true,
        classGroupId: parsed.data.classGroupId || null,
      },
    });
  } catch (err) {
    if (isPrismaUniqueError(err)) {
      return {
        ok: false,
        error: "Tên đăng nhập hoặc email này đã được dùng cho tài khoản khác.",
      };
    }
    throw err;
  }
  revalidatePath("/quan-tri/hoc-sinh");
  revalidatePath("/quan-tri");
  return {
    ok: true,
    message: `Đã cấp tài khoản cho học sinh "${parsed.data.fullName}" (${parsed.data.username})!`,
  };
}

export async function toggleStudentActive(formData: FormData) {
  await requireTeacher();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return { ok: false, error: "Không xác định được tài khoản." };
  const nextActive = formData.get("isActive") === "true";

  await prisma.user.update({
    where: { id: id.data },
    data: { isActive: nextActive },
  });
  revalidatePath("/quan-tri/hoc-sinh");
  return {
    ok: true,
    message: nextActive
      ? "Đã mở khóa tài khoản học sinh."
      : "Đã khóa tài khoản học sinh.",
  };
}

export async function updateStudentClassGroup(formData: FormData) {
  await requireTeacher();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return { ok: false, error: "Không xác định được học sinh." };
  const classGroupId = String(formData.get("classGroupId") || "").trim() || null;

  await prisma.user.update({
    where: { id: id.data },
    data: { classGroupId },
  });
  revalidatePath("/quan-tri/hoc-sinh");
  return { ok: true, message: "Đã cập nhật lớp học cho học sinh!" };
}

export async function resetStudentPassword(formData: FormData) {
  await requireTeacher();
  const parsed = z
    .object({
      id: z.string().min(1),
      newPassword: z.string().trim().min(4).max(100),
    })
    .safeParse({
      id: formData.get("id"),
      newPassword: formData.get("newPassword"),
    });
  if (!parsed.success) {
    return { ok: false, error: "Mật khẩu mới phải có ít nhất 4 ký tự." };
  }

  const passwordHash = await bcrypt.hash(parsed.data.newPassword, 10);
  await prisma.user.update({
    where: { id: parsed.data.id },
    data: { passwordHash },
  });
  revalidatePath("/quan-tri/hoc-sinh");
  return { ok: true, message: "Đã đặt lại mật khẩu học sinh thành công!" };
}

// ============ CHUYÊN ĐỀ, BÀI GIẢNG & TÀI LIỆU GOOGLE DRIVE ============

export async function createCourse(formData: FormData) {
  await requireTeacher();
  const parsed = courseSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description") ?? "",
    order: formData.get("order") ?? 0,
    isPublic: formData.get("isPublic") === "on",
    targetGrade: formData.get("targetGrade") ?? "",
    classGroupId: formData.get("classGroupId") ?? "",
  });
  if (!parsed.success) {
    return { ok: false, error: "Tên chuyên đề phải có ít nhất 2 ký tự." };
  }

  await prisma.course.create({
    data: {
      title: parsed.data.title,
      description: parsed.data.description,
      order: parsed.data.order,
      isPublic: parsed.data.isPublic,
      targetGrade: parsed.data.targetGrade,
      classGroupId: parsed.data.classGroupId || null,
    },
  });
  revalidatePath("/quan-tri/chuyen-de");
  revalidatePath("/lop-hoc");
  return { ok: true, message: `Đã tạo chuyên đề "${parsed.data.title}"!` };
}

export async function updateCourseTarget(formData: FormData) {
  await requireTeacher();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return { ok: false, error: "Không xác định được chuyên đề." };
  const targetGrade = String(formData.get("targetGrade") || "").trim();
  const classGroupId = String(formData.get("classGroupId") || "").trim() || null;

  await prisma.course.update({
    where: { id: id.data },
    data: { targetGrade, classGroupId },
  });
  revalidatePath("/quan-tri/chuyen-de");
  revalidatePath("/lop-hoc");
  return { ok: true, message: "Đã cập nhật phân khối/lớp cho chuyên đề!" };
}

export async function deleteCourse(formData: FormData) {
  await requireTeacher();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return { ok: false, error: "Không xác định được chuyên đề." };
  await prisma.course.delete({ where: { id: id.data } });
  revalidatePath("/quan-tri/chuyen-de");
  revalidatePath("/lop-hoc");
  return { ok: true, message: "Đã xóa chuyên đề thành công." };
}

export async function createLesson(formData: FormData) {
  await requireTeacher();
  const parsed = lessonSchema.safeParse({
    courseId: formData.get("courseId"),
    title: formData.get("title"),
    order: formData.get("order") ?? 0,
    youtubeUrl: formData.get("youtubeUrl") ?? "",
    summaryMarkdown: formData.get("summaryMarkdown") ?? "",
    isPublic: formData.get("isPublic") === "on",
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: "Vui lòng chọn chuyên đề và nhập tên bài giảng (≥2 ký tự).",
    };
  }

  await prisma.lesson.create({
    data: {
      courseId: parsed.data.courseId,
      title: parsed.data.title,
      order: parsed.data.order,
      youtubeUrl: parsed.data.youtubeUrl || null,
      summaryMarkdown: parsed.data.summaryMarkdown,
      isPublic: parsed.data.isPublic,
    },
  });
  revalidatePath("/quan-tri/chuyen-de");
  revalidatePath("/lop-hoc");
  revalidatePath("/");
  return { ok: true, message: `Đã thêm bài giảng "${parsed.data.title}"!` };
}

export async function deleteLesson(formData: FormData) {
  await requireTeacher();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return { ok: false, error: "Không xác định được bài giảng." };
  await prisma.lesson.delete({ where: { id: id.data } });
  revalidatePath("/quan-tri/chuyen-de");
  revalidatePath("/lop-hoc");
  return { ok: true, message: "Đã xóa bài giảng thành công." };
}

export async function createMaterial(formData: FormData) {
  await requireTeacher();
  const parsed = materialSchema.safeParse({
    title: formData.get("title"),
    category: formData.get("category") ?? "WORKSHEET",
    driveUrl: formData.get("driveUrl"),
    description: formData.get("description") ?? "",
    lessonId: formData.get("lessonId") ?? "",
    isPublic: formData.get("isPublic") === "on",
    targetGrade: formData.get("targetGrade") ?? "",
    classGroupId: formData.get("classGroupId") ?? "",
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: "Vui lòng nhập tên tài liệu (≥2 ký tự) và dán link Google Drive hợp lệ.",
    };
  }

  const driveFileId = extractDriveFileId(parsed.data.driveUrl);

  await prisma.material.create({
    data: {
      title: parsed.data.title,
      category: parsed.data.category,
      driveUrl: parsed.data.driveUrl,
      driveFileId,
      description: parsed.data.description,
      lessonId: parsed.data.lessonId || null,
      isPublic: parsed.data.isPublic,
      targetGrade: parsed.data.targetGrade,
      classGroupId: parsed.data.classGroupId || null,
    },
  });
  revalidatePath("/");
  revalidatePath("/quan-tri/chuyen-de");
  revalidatePath("/tai-lieu-mien-phi");
  revalidatePath("/lop-hoc");
  return { ok: true, message: `Đã thêm tài liệu "${parsed.data.title}"!` };
}

export async function deleteMaterial(formData: FormData) {
  await requireTeacher();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return { ok: false, error: "Không xác định được tài liệu." };
  await prisma.material.delete({ where: { id: id.data } });
  revalidatePath("/");
  revalidatePath("/quan-tri/chuyen-de");
  revalidatePath("/tai-lieu-mien-phi");
  revalidatePath("/lop-hoc");
  return { ok: true, message: "Đã xóa tài liệu thành công." };
}

export async function updateMaterial(formData: FormData) {
  await requireTeacher();
  const parsed = z
    .object({
      id: z.string().min(1),
      title: z.string().trim().min(2).max(200),
      category: z.enum(["LESSON_PLAN", "WORKSHEET", "ANSWER_KEY", "MOCK_EXAM"]),
      driveUrl: z.string().trim().min(5),
      description: z.string().trim().max(1000).default(""),
      lessonId: z.string().trim().optional().or(z.literal("")),
      isPublic: z.boolean(),
      targetGrade: z.string().trim().max(10).default(""),
      classGroupId: z.string().trim().optional().or(z.literal("")),
    })
    .safeParse({
      id: formData.get("id"),
      title: formData.get("title"),
      category: formData.get("category") ?? "WORKSHEET",
      driveUrl: formData.get("driveUrl"),
      description: formData.get("description") ?? "",
      lessonId: formData.get("lessonId") ?? "",
      isPublic: formData.get("isPublic") === "on",
      targetGrade: formData.get("targetGrade") ?? "",
      classGroupId: formData.get("classGroupId") ?? "",
    });
  if (!parsed.success) {
    return {
      ok: false,
      error: "Tên tài liệu (≥2 ký tự) hoặc link Google Drive chưa hợp lệ.",
    };
  }

  const driveFileId = extractDriveFileId(parsed.data.driveUrl);
  await prisma.material.update({
    where: { id: parsed.data.id },
    data: {
      title: parsed.data.title,
      category: parsed.data.category,
      driveUrl: parsed.data.driveUrl,
      driveFileId,
      description: parsed.data.description,
      lessonId: parsed.data.lessonId || null,
      isPublic: parsed.data.isPublic,
      targetGrade: parsed.data.targetGrade,
      classGroupId: parsed.data.classGroupId || null,
    },
  });
  revalidatePath("/");
  revalidatePath("/quan-tri/chuyen-de");
  revalidatePath("/tai-lieu-mien-phi");
  revalidatePath("/lop-hoc");
  return { ok: true, message: "Đã lưu thay đổi tài liệu!" };
}

export async function toggleMaterialPublic(formData: FormData) {
  await requireTeacher();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return { ok: false, error: "Không xác định được tài liệu." };
  const nextPublic = formData.get("isPublic") === "true";

  await prisma.material.update({
    where: { id: id.data },
    data: { isPublic: nextPublic },
  });
  revalidatePath("/");
  revalidatePath("/quan-tri/chuyen-de");
  revalidatePath("/tai-lieu-mien-phi");
  revalidatePath("/lop-hoc");
  return {
    ok: true,
    message: nextPublic
      ? "Đã chuyển tài liệu sang Công khai (khách tải được)."
      : "Đã chuyển tài liệu sang Nội bộ lớp học.",
  };
}

const bulkMaterialItemSchema = z.object({
  fileId: z.string().min(5),
  title: z.string().trim().min(1).max(200),
  driveUrl: z.string().trim().url(),
  category: z.enum(["LESSON_PLAN", "WORKSHEET", "ANSWER_KEY", "MOCK_EXAM"]),
  lessonId: z.string().trim().optional().nullable(),
  isPublic: z.boolean(),
  targetGrade: z.string().trim().max(10).optional().default(""),
  classGroupId: z.string().trim().optional().nullable(),
});

export async function bulkImportDriveMaterials(
  items: Array<z.infer<typeof bulkMaterialItemSchema>>
): Promise<{ insertedCount?: number; error?: string }> {
  await requireTeacher();

  const parsed = z.array(bulkMaterialItemSchema).min(1).safeParse(items);
  if (!parsed.success) {
    return { error: "Danh sách file nhập không hợp lệ." };
  }

  const existing = await prisma.material.findMany({
    where: { driveFileId: { in: parsed.data.map((i) => i.fileId) } },
    select: { driveFileId: true },
  });
  const existingSet = new Set(existing.map((e) => e.driveFileId));

  const toInsert = parsed.data.filter((i) => !existingSet.has(i.fileId));
  if (toInsert.length === 0) {
    return { error: "Tất cả các file đã chọn đều đã có trên hệ thống." };
  }

  await prisma.material.createMany({
    data: toInsert.map((item) => ({
      title: item.title,
      category: item.category,
      driveUrl: item.driveUrl,
      driveFileId: item.fileId,
      lessonId: item.lessonId || null,
      isPublic: item.isPublic,
      targetGrade: item.targetGrade ?? "",
      classGroupId: item.classGroupId || null,
    })),
  });

  revalidatePath("/");
  revalidatePath("/quan-tri/chuyen-de");
  revalidatePath("/tai-lieu-mien-phi");
  revalidatePath("/lop-hoc");
  return { insertedCount: toInsert.length };
}

export async function saveDriveFolderSettings(
  publicFolderUrl: string,
  internalFolderUrl: string
): Promise<{ ok?: boolean; error?: string }> {
  await requireTeacher();

  const schema = z.object({
    publicFolderUrl: z.string().trim().max(500),
    internalFolderUrl: z.string().trim().max(500),
  });
  const parsed = schema.safeParse({ publicFolderUrl, internalFolderUrl });
  if (!parsed.success) {
    return { error: "Đường dẫn thư mục không hợp lệ." };
  }

  await prisma.$transaction([
    prisma.appSetting.upsert({
      where: { key: "DRIVE_PUBLIC_FOLDER_URL" },
      update: { value: parsed.data.publicFolderUrl },
      create: { key: "DRIVE_PUBLIC_FOLDER_URL", value: parsed.data.publicFolderUrl },
    }),
    prisma.appSetting.upsert({
      where: { key: "DRIVE_INTERNAL_FOLDER_URL" },
      update: { value: parsed.data.internalFolderUrl },
      create: { key: "DRIVE_INTERNAL_FOLDER_URL", value: parsed.data.internalFolderUrl },
    }),
  ]);

  revalidatePath("/quan-tri/chuyen-de");
  return { ok: true };
}

// ============ ĐỀ LUYỆN TẬP & CÂU HỎI ============

export async function createQuiz(formData: FormData) {
  await requireTeacher();
  const parsed = quizSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description") ?? "",
    examType: formData.get("examType") ?? "MIXED",
    passageMarkdown: formData.get("passageMarkdown") ?? "",
    courseId: formData.get("courseId") ?? "",
    targetGrade: formData.get("targetGrade") ?? "",
    classGroupId: formData.get("classGroupId") ?? "",
    durationMinutes: formData.get("durationMinutes") ?? 45,
    maxAttempts: formData.get("maxAttempts") ?? 3,
    openAt: formData.get("openAt") ?? "",
    closeAt: formData.get("closeAt") ?? "",
  });
  if (!parsed.success) {
    return { ok: false, error: "Vui lòng nhập tên đề luyện tập (≥2 ký tự) và thời gian hợp lệ." };
  }

  const createdQuiz = await prisma.quiz.create({
    data: {
      title: parsed.data.title,
      description: parsed.data.description,
      examType: parsed.data.examType,
      passageMarkdown: parsed.data.passageMarkdown,
      courseId: parsed.data.courseId || null,
      targetGrade: parsed.data.targetGrade,
      classGroupId: parsed.data.classGroupId || null,
      durationMinutes: parsed.data.durationMinutes,
      maxAttempts: parsed.data.maxAttempts,
      openAt: parsed.data.openAt ? new Date(parsed.data.openAt) : null,
      closeAt: parsed.data.closeAt ? new Date(parsed.data.closeAt) : null,
    },
  });

  const revealMode = String(formData.get("answerRevealMode") || "AUTO");
  if (["AUTO", "AFTER_SUBMIT", "AFTER_GRADED", "AFTER_CLOSE"].includes(revealMode)) {
    await prisma.appSetting.upsert({
      where: { key: getQuizRevealSettingKey(createdQuiz.id) },
      update: { value: revealMode },
      create: { key: getQuizRevealSettingKey(createdQuiz.id), value: revealMode },
    });
  }

  revalidatePath("/quan-tri/de-thi");
  revalidatePath("/lop-hoc");
  return { ok: true, message: `Đã tạo đề "${parsed.data.title}" thành công!` };
}

export async function updateQuizPassage(formData: FormData) {
  await requireTeacher();
  const parsed = z
    .object({
      quizId: z.string().min(1),
      examType: z.enum(["MCQ", "ESSAY", "MIXED"]).default("MIXED"),
      passageMarkdown: z.string().trim().max(30000).default(""),
    })
    .safeParse({
      quizId: formData.get("quizId"),
      examType: formData.get("examType") ?? "MIXED",
      passageMarkdown: formData.get("passageMarkdown") ?? "",
    });
  if (!parsed.success) {
    return { ok: false, error: "Nội dung ngữ liệu không hợp lệ (tối đa 30.000 ký tự)." };
  }

  await prisma.quiz.update({
    where: { id: parsed.data.quizId },
    data: {
      examType: parsed.data.examType,
      passageMarkdown: parsed.data.passageMarkdown,
    },
  });
  revalidatePath(`/quan-tri/de-thi/${parsed.data.quizId}`);
  revalidatePath(`/lop-hoc/bai-tap/${parsed.data.quizId}`);
  return { ok: true, message: "Đã lưu loại đề và ngữ liệu đọc hiểu chung!" };
}

export async function deleteQuiz(formData: FormData) {
  await requireTeacher();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return { ok: false, error: "Không xác định được đề cần xóa." };

  const attemptIds = await prisma.quizAttempt.findMany({
    where: { quizId: id.data },
    select: { id: true },
  });
  const keysToClean = [
    getQuizRevealSettingKey(id.data),
    getQuizShuffleSettingKey(id.data),
    getQuizRubricKey(id.data),
    ...attemptIds.map((a) => getAttemptAiDraftKey(a.id)),
  ];

  await prisma.$transaction([
    prisma.quiz.delete({ where: { id: id.data } }),
    prisma.appSetting.deleteMany({
      where: { key: { in: keysToClean } },
    }),
  ]);
  revalidatePath("/quan-tri/de-thi");
  revalidatePath("/quan-tri");
  revalidatePath("/quan-tri/thong-ke");
  revalidatePath("/lop-hoc");
  return { ok: true, message: "Đã xóa đề luyện tập thành công." };
}

export async function createQuestion(formData: FormData) {
  await requireTeacher();
  const questionType = String(formData.get("questionType") || "MCQ");
  const parsed = questionSchema.safeParse({
    quizId: formData.get("quizId"),
    questionType,
    maxScore: formData.get("maxScore") ?? 1,
    contentMarkdown: formData.get("contentMarkdown"),
    imageUrl: formData.get("imageUrl") ?? "",
    optionA: formData.get("optionA") ?? "",
    optionB: formData.get("optionB") ?? "",
    optionC: formData.get("optionC") ?? "",
    optionD: formData.get("optionD") ?? "",
    correctOption:
      questionType === "ESSAY"
        ? ""
        : String(formData.get("correctOption") || "A").toUpperCase(),
    explanationMarkdown: formData.get("explanationMarkdown") ?? "",
  });
  if (!parsed.success) {
    return { ok: false, error: "Vui lòng nhập nội dung câu hỏi và điểm số hợp lệ." };
  }

  if (
    parsed.data.questionType === "MCQ" &&
    (!parsed.data.optionA ||
      !parsed.data.optionB ||
      !parsed.data.optionC ||
      !parsed.data.optionD ||
      !parsed.data.correctOption)
  ) {
    return {
      ok: false,
      error: "Câu trắc nghiệm cần điền đủ cả 4 phương án A, B, C, D và chọn đáp án đúng.",
    };
  }

  const count = await prisma.question.count({ where: { quizId: parsed.data.quizId } });
  await prisma.question.create({
    data: {
      quizId: parsed.data.quizId,
      order: count + 1,
      questionType: parsed.data.questionType,
      maxScore: parsed.data.maxScore,
      contentMarkdown: parsed.data.contentMarkdown,
      imageUrl: parsed.data.imageUrl || null,
      optionA: parsed.data.questionType === "ESSAY" ? "" : parsed.data.optionA,
      optionB: parsed.data.questionType === "ESSAY" ? "" : parsed.data.optionB,
      optionC: parsed.data.questionType === "ESSAY" ? "" : parsed.data.optionC,
      optionD: parsed.data.questionType === "ESSAY" ? "" : parsed.data.optionD,
      correctOption:
        parsed.data.questionType === "ESSAY" ? "" : parsed.data.correctOption,
      explanationMarkdown: parsed.data.explanationMarkdown,
    },
  });
  revalidatePath(`/quan-tri/de-thi/${parsed.data.quizId}`);
  return { ok: true, message: `Đã thêm Câu ${count + 1} vào đề thi!` };
}

export async function gradeEssayAttempt(formData: FormData) {
  await requireTeacher();
  const attemptId = String(formData.get("attemptId") || "");
  const teacherFeedback = String(formData.get("teacherFeedback") || "").trim();
  if (!attemptId) return { ok: false, error: "Không xác định được bài làm cần chấm." };

  const attempt = await prisma.quizAttempt.findUnique({
    where: { id: attemptId },
    include: {
      quiz: { include: { questions: { orderBy: { order: "asc" } } } },
    },
  });
  if (!attempt || attempt.status !== "SUBMITTED") {
    return { ok: false, error: "Bài làm không tồn tại hoặc chưa được nộp." };
  }

  let answers: Record<string, unknown> = {};
  try {
    answers = JSON.parse(attempt.answersJson);
  } catch {
    answers = {};
  }

  const essayScores: Record<string, { score: number; comment: string }> = {};
  let totalEarned = 0;
  let totalMax = 0;

  for (const q of attempt.quiz.questions) {
    totalMax += q.maxScore;
    if (q.questionType === "ESSAY") {
      const rawScore = Number(formData.get(`score_${q.id}`) ?? 0);
      const clamped = Math.max(
        0,
        Math.min(q.maxScore, Number.isFinite(rawScore) ? rawScore : 0)
      );
      const comment = String(formData.get(`comment_${q.id}`) ?? "").trim();
      essayScores[q.id] = { score: clamped, comment };
      totalEarned += clamped;
    } else {
      if (answers[q.id] === q.correctOption) {
        totalEarned += q.maxScore;
      }
    }
  }

  const hasEssay = attempt.quiz.questions.some((q) => q.questionType === "ESSAY");
  const { score: finalScore } = computeQuizScore({
    earned: totalEarned,
    totalMax,
    hasEssay,
  });

  await prisma.quizAttempt.update({
    where: { id: attempt.id },
    data: {
      essayScoresJson: JSON.stringify(essayScores),
      teacherFeedback,
      score: finalScore,
      gradingStatus: "GRADED",
    },
  });

  revalidatePath("/quan-tri");
  revalidatePath(`/quan-tri/cham-bai/${attempt.id}`);
  revalidatePath("/quan-tri/thong-ke");
  revalidatePath("/lop-hoc");
  revalidatePath(`/lop-hoc/bai-tap/${attempt.quizId}`);
  revalidatePath(`/lop-hoc/bai-lam/${attempt.id}`);

  // Truy vấn trực tiếp bài chờ chấm tiếp theo trên server (không tin cậy ID gửi từ client form)
  if (formData.get("goNext") === "1") {
    const nextPending =
      (await prisma.quizAttempt.findFirst({
        where: {
          id: { not: attempt.id },
          quizId: attempt.quizId,
          status: "SUBMITTED",
          gradingStatus: "PENDING_REVIEW",
        },
        orderBy: { submittedAt: "asc" },
        select: { id: true },
      })) ??
      (await prisma.quizAttempt.findFirst({
        where: {
          id: { not: attempt.id },
          status: "SUBMITTED",
          gradingStatus: "PENDING_REVIEW",
        },
        orderBy: { submittedAt: "asc" },
        select: { id: true },
      }));

    if (nextPending) {
      redirect(`/quan-tri/cham-bai/${nextPending.id}`);
    }
    redirect(`/quan-tri/thong-ke?quizId=${attempt.quizId}`);
  }

  return {
    ok: true,
    message: "Đã lưu & công bố điểm chính thức cho học sinh!",
  };
}

export async function deleteQuestion(formData: FormData) {
  await requireTeacher();
  const id = idSchema.safeParse(formData.get("id"));
  const quizId = idSchema.safeParse(formData.get("quizId"));
  if (!id.success || !quizId.success) {
    return { ok: false, error: "Không xác định được câu hỏi cần xóa." };
  }
  await prisma.question.delete({ where: { id: id.data } });
  revalidatePath(`/quan-tri/de-thi/${quizId.data}`);
  return { ok: true, message: "Đã xóa câu hỏi khỏi đề." };
}

export async function updateQuestion(
  payload: {
    id: string;
    quizId: string;
    questionType: "MCQ" | "ESSAY";
    maxScore: number;
    contentMarkdown: string;
    imageUrl?: string;
    optionA?: string;
    optionB?: string;
    optionC?: string;
    optionD?: string;
    correctOption?: "A" | "B" | "C" | "D" | "";
    explanationMarkdown?: string;
  }
): Promise<{ ok?: boolean; error?: string }> {
  await requireTeacher();

  const parsed = z
    .object({
      id: z.string().min(1),
      quizId: z.string().min(1),
      questionType: z.enum(["MCQ", "ESSAY"]),
      maxScore: z.coerce.number().min(0.25).max(10),
      contentMarkdown: z.string().trim().min(1, "Nội dung câu hỏi không được trống"),
      imageUrl: z.string().trim().optional().default(""),
      optionA: z.string().trim().optional().default(""),
      optionB: z.string().trim().optional().default(""),
      optionC: z.string().trim().optional().default(""),
      optionD: z.string().trim().optional().default(""),
      correctOption: z.enum(["A", "B", "C", "D", ""]).optional().default(""),
      explanationMarkdown: z.string().trim().optional().default(""),
    })
    .safeParse(payload);

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dữ liệu câu hỏi không hợp lệ" };
  }

  await prisma.question.update({
    where: { id: parsed.data.id },
    data: {
      questionType: parsed.data.questionType,
      maxScore: parsed.data.maxScore,
      contentMarkdown: parsed.data.contentMarkdown,
      imageUrl: parsed.data.imageUrl || null,
      optionA: parsed.data.questionType === "MCQ" ? parsed.data.optionA : "",
      optionB: parsed.data.questionType === "MCQ" ? parsed.data.optionB : "",
      optionC: parsed.data.questionType === "MCQ" ? parsed.data.optionC : "",
      optionD: parsed.data.questionType === "MCQ" ? parsed.data.optionD : "",
      correctOption:
        parsed.data.questionType === "MCQ" ? parsed.data.correctOption : "",
      explanationMarkdown: parsed.data.explanationMarkdown,
    },
  });

  revalidatePath(`/quan-tri/de-thi/${parsed.data.quizId}`);
  revalidatePath(`/lop-hoc/bai-tap/${parsed.data.quizId}`);
  return { ok: true };
}

export async function updateSectionGroup(payload: {
  quizId: string;
  questionIds: string[];
  sectionTitle: string;
  sectionPassage: string;
}): Promise<{ ok?: boolean; error?: string }> {
  await requireTeacher();

  const parsed = z
    .object({
      quizId: z.string().min(1),
      questionIds: z.array(z.string().min(1)).min(1),
      sectionTitle: z.string().trim().max(250),
      sectionPassage: z.string().trim().max(30000),
    })
    .safeParse(payload);

  if (!parsed.success) {
    return { error: "Dữ liệu phần đề không hợp lệ" };
  }

  await prisma.question.updateMany({
    where: {
      id: { in: parsed.data.questionIds },
      quizId: parsed.data.quizId,
    },
    data: {
      sectionTitle: parsed.data.sectionTitle,
      sectionPassage: parsed.data.sectionPassage,
    },
  });

  revalidatePath(`/quan-tri/de-thi/${parsed.data.quizId}`);
  revalidatePath(`/lop-hoc/bai-tap/${parsed.data.quizId}`);
  return { ok: true };
}

export async function importQuestionsBulk(
  quizId: string,
  rawText: string
): Promise<{ insertedCount?: number; error?: string }> {
  await requireTeacher();
  const parsedInput = z
    .object({
      quizId: z.string().min(1),
      rawText: z.string().min(5, "Vui lòng dán nội dung câu hỏi."),
    })
    .safeParse({ quizId, rawText });

  if (!parsedInput.success) {
    return { error: parsedInput.error.issues[0]?.message ?? "Dữ liệu không hợp lệ." };
  }

  const { passageMarkdown, questions, errors } = parseBulkQuestionsText(
    parsedInput.data.rawText
  );
  if (questions.length === 0) {
    return {
      error:
        errors[0] ||
        'Không tìm thấy câu hỏi hợp lệ. Hãy kiểm tra định dạng bắt đầu bằng "Câu 1: ...".',
    };
  }

  const existingCount = await prisma.question.count({ where: { quizId } });
  await prisma.$transaction(async (tx) => {
    if (passageMarkdown) {
      const currentQuiz = await tx.quiz.findUnique({
        where: { id: quizId },
        select: { passageMarkdown: true },
      });
      if (currentQuiz && !currentQuiz.passageMarkdown.trim()) {
        await tx.quiz.update({
          where: { id: quizId },
          data: { passageMarkdown },
        });
      }
    }

    await tx.question.createMany({
      data: questions.map((q, idx) => ({
        quizId,
        order: existingCount + idx + 1,
        sectionTitle: q.sectionTitle,
        sectionPassage: q.sectionPassage,
        questionType: q.questionType,
        maxScore: q.maxScore,
        contentMarkdown: q.contentMarkdown,
        optionA: q.optionA,
        optionB: q.optionB,
        optionC: q.optionC,
        optionD: q.optionD,
        correctOption: q.correctOption,
        explanationMarkdown: q.explanationMarkdown,
      })),
    });
  });

  revalidatePath(`/quan-tri/de-thi/${quizId}`);
  return { insertedCount: questions.length };
}

const aiImportExamItemSchema = z.object({
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(1000).default(""),
  examType: z.enum(["MCQ", "ESSAY", "MIXED"]).default("MIXED"),
  durationMinutes: z.coerce.number().int().min(5).max(300).default(45),
  maxAttempts: z.coerce.number().int().min(1).max(50).default(3),
  courseId: z.string().trim().optional().nullable(),
  targetGrade: z.string().trim().max(10).optional().default(""),
  classGroupId: z.string().trim().optional().nullable(),
  passageMarkdown: z.string().default(""),
  questions: z
    .array(
      z.object({
        sectionTitle: z.string().trim().max(240).optional().default(""),
        sectionPassage: z.string().optional().default(""),
        questionType: z.enum(["MCQ", "ESSAY"]),
        maxScore: z.coerce.number().min(0.25).max(10).default(1),
        contentMarkdown: z.string().trim().min(1),
        optionA: z.string().default(""),
        optionB: z.string().default(""),
        optionC: z.string().default(""),
        optionD: z.string().default(""),
        correctOption: z.enum(["A", "B", "C", "D", ""]).default(""),
        explanationMarkdown: z.string().default(""),
      })
    )
    .min(1),
});

export async function createQuizzesFromAiImport(
  exams: Array<z.infer<typeof aiImportExamItemSchema>>
): Promise<{ createdCount?: number; error?: string }> {
  await requireTeacher();

  const parsed = z.array(aiImportExamItemSchema).min(1).safeParse(exams);
  if (!parsed.success) {
    return { error: "Dữ liệu đề cần tạo không hợp lệ." };
  }

  await prisma.$transaction(async (tx) => {
    for (const exam of parsed.data) {
      await tx.quiz.create({
        data: {
          title: exam.title,
          description: exam.description,
          examType: exam.examType,
          durationMinutes: exam.durationMinutes,
          maxAttempts: exam.maxAttempts,
          courseId: exam.courseId || null,
          targetGrade: exam.targetGrade ?? "",
          classGroupId: exam.classGroupId || null,
          passageMarkdown: exam.passageMarkdown,
          questions: {
            create: exam.questions.map((q, idx) => ({
              order: idx + 1,
              sectionTitle: q.sectionTitle ?? "",
              sectionPassage: q.sectionPassage ?? "",
              questionType: q.questionType,
              maxScore: q.maxScore,
              contentMarkdown: q.contentMarkdown,
              optionA: q.questionType === "MCQ" ? q.optionA : "",
              optionB: q.questionType === "MCQ" ? q.optionB : "",
              optionC: q.questionType === "MCQ" ? q.optionC : "",
              optionD: q.questionType === "MCQ" ? q.optionD : "",
              correctOption: q.questionType === "MCQ" ? q.correctOption : "",
              explanationMarkdown: q.explanationMarkdown,
            })),
          },
        },
      });
    }
  });

  revalidatePath("/quan-tri/de-thi");
  revalidatePath("/quan-tri/chuyen-de");
  revalidatePath("/lop-hoc");
  return { createdCount: parsed.data.length };
}

const appendSectionSchema = z.object({
  title: z.string().trim().default(""),
  passageMarkdown: z.string().default(""),
  questions: aiImportExamItemSchema.shape.questions,
});

export async function appendAiQuestionsToQuiz(
  quizId: string,
  sections: Array<z.infer<typeof appendSectionSchema>>
): Promise<{ insertedCount?: number; error?: string }> {
  await requireTeacher();

  const parsed = z
    .object({
      quizId: z.string().min(1),
      sections: z.array(appendSectionSchema).min(1),
    })
    .safeParse({ quizId, sections });

  if (!parsed.success) {
    return { error: "Dữ liệu câu hỏi không hợp lệ." };
  }

  const existingCount = await prisma.question.count({
    where: { quizId: parsed.data.quizId },
  });

  const rows: Array<{
    quizId: string;
    order: number;
    sectionTitle: string;
    sectionPassage: string;
    questionType: string;
    maxScore: number;
    contentMarkdown: string;
    optionA: string;
    optionB: string;
    optionC: string;
    optionD: string;
    correctOption: string;
    explanationMarkdown: string;
  }> = [];

  const multiSectionUpload = parsed.data.sections.length > 1;
  let cursor = existingCount;
  for (const sec of parsed.data.sections) {
    const hasPerQuestionPassage = sec.questions.some(
      (item) => (item.sectionPassage ?? "").trim().length > 0
    );
    const firstQuestionSectionTitle = (sec.questions[0]?.sectionTitle ?? "").trim();

    for (const q of sec.questions) {
      cursor += 1;
      const qSecTitle = (q.sectionTitle ?? "").trim();
      const qSecPassage = (q.sectionPassage ?? "").trim();
      const effectiveSectionTitle = qSecTitle
        ? multiSectionUpload && sec.title && !qSecTitle.startsWith(sec.title)
          ? `${sec.title} — ${qSecTitle}`
          : qSecTitle
        : sec.title;
      // Nếu AI đặt ngữ liệu chung ở sec.passageMarkdown mà chưa gán vào từng câu -> gắn vào nhóm phần đầu tiên (VD: Phần I. Đọc hiểu), không lặp sang Phần II. Viết
      const effectiveSectionPassage =
        qSecPassage ||
        (!hasPerQuestionPassage &&
        sec.passageMarkdown.trim() &&
        qSecTitle === firstQuestionSectionTitle
          ? sec.passageMarkdown
          : "");

      rows.push({
        quizId: parsed.data.quizId,
        order: cursor,
        sectionTitle: effectiveSectionTitle,
        sectionPassage: effectiveSectionPassage,
        questionType: q.questionType,
        maxScore: q.maxScore,
        contentMarkdown: q.contentMarkdown,
        optionA: q.questionType === "MCQ" ? q.optionA : "",
        optionB: q.questionType === "MCQ" ? q.optionB : "",
        optionC: q.questionType === "MCQ" ? q.optionC : "",
        optionD: q.questionType === "MCQ" ? q.optionD : "",
        correctOption: q.questionType === "MCQ" ? q.correctOption : "",
        explanationMarkdown: q.explanationMarkdown,
      });
    }
  }

  await prisma.question.createMany({ data: rows });

  revalidatePath(`/quan-tri/de-thi/${parsed.data.quizId}`);
  revalidatePath(`/lop-hoc/bai-tap/${parsed.data.quizId}`);
  return { insertedCount: rows.length };
}

export async function importQuestionsCsv(formData: FormData) {
  await requireTeacher();
  const quizId = String(formData.get("quizId") || "");
  const file = formData.get("csvFile") as File | null;
  if (!quizId || !file || file.size === 0) {
    return { ok: false, error: "Vui lòng chọn một file CSV hợp lệ." };
  }

  const text = await file.text();
  const parsed = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: true,
  });

  const existingCount = await prisma.question.count({ where: { quizId } });
  const rows = parsed.data
    .map((row, idx) => {
      const content = (row.content || row.cau_hoi || "").trim();
      const optionA = (row.optionA || row.A || "").trim();
      const optionB = (row.optionB || row.B || "").trim();
      const optionC = (row.optionC || row.C || "").trim();
      const optionD = (row.optionD || row.D || "").trim();
      const correct = (row.correctOption || row.dap_an || "A").trim().toUpperCase();
      const explanation = (row.explanation || row.loi_giai || "").trim();
      const imageUrl = (row.imageUrl || row.anh || "").trim() || null;

      if (!content || !optionA || !optionB || !optionC || !optionD) return null;
      return {
        quizId,
        order: existingCount + idx + 1,
        contentMarkdown: content,
        imageUrl,
        optionA,
        optionB,
        optionC,
        optionD,
        correctOption: ["A", "B", "C", "D"].includes(correct) ? correct : "A",
        explanationMarkdown: explanation,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  if (rows.length === 0) {
    return {
      ok: false,
      error: "Không tìm thấy câu hỏi hợp lệ trong file CSV (kiểm tra tên cột theo file mẫu).",
    };
  }

  await prisma.question.createMany({ data: rows });
  revalidatePath(`/quan-tri/de-thi/${quizId}`);
  return { ok: true, message: `Đã nhập thành công ${rows.length} câu hỏi từ file CSV!` };
}

// ============ TƯ VẤN & THÔNG BÁO ============

export async function updateConsultationStatus(formData: FormData) {
  await requireTeacher();
  const parsed = z
    .object({
      id: z.string().min(1),
      status: z.enum(["NEW", "CONTACTED", "ENROLLED"]),
    })
    .safeParse({
      id: formData.get("id"),
      status: formData.get("status"),
    });
  if (!parsed.success) {
    return { ok: false, error: "Trạng thái tư vấn không hợp lệ." };
  }

  await prisma.consultationRequest.update({
    where: { id: parsed.data.id },
    data: { status: parsed.data.status },
  });
  revalidatePath("/quan-tri/tu-van");
  revalidatePath("/quan-tri");
  return { ok: true, message: "Đã cập nhật trạng thái yêu cầu tư vấn!" };
}

export async function createAnnouncement(formData: FormData) {
  await requireTeacher();
  const parsed = announcementSchema.safeParse({
    title: formData.get("title"),
    content: formData.get("content"),
    scheduleTag: formData.get("scheduleTag") ?? "",
    isPublic: formData.get("isPublic") === "on",
    isPinned: formData.get("isPinned") === "on",
  });
  if (!parsed.success) {
    return { ok: false, error: "Vui lòng nhập tiêu đề (≥2 ký tự) và nội dung thông báo." };
  }

  await prisma.announcement.create({ data: parsed.data });
  revalidatePath("/quan-tri/tu-van");
  revalidatePath("/");
  revalidatePath("/lop-hoc");
  return { ok: true, message: `Đã đăng thông báo "${parsed.data.title}"!` };
}

export async function deleteAnnouncement(formData: FormData) {
  await requireTeacher();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return { ok: false, error: "Không xác định được thông báo." };
  await prisma.announcement.delete({ where: { id: id.data } });
  revalidatePath("/quan-tri/tu-van");
  revalidatePath("/");
  return { ok: true, message: "Đã xóa thông báo." };
}

// ============ CÀI ĐẶT TRANG CHỦ, SỬA BÀI GIẢNG & SỬA ĐỀ ============

export async function saveSiteSettings(formData: FormData) {
  const teacher = await requireTeacher();
  const parsed = z
    .object({
      brandName: z.string().trim().min(2).max(120),
      teacherName: z.string().trim().min(2).max(120),
      teacherTitle: z.string().trim().max(200).default(""),
      teacherPhone: z.string().trim().max(50).default(""),
      teacherEmail: z.string().trim().max(120).default(""),
      teacherLocation: z.string().trim().max(200).default(""),
      teacherQuote: z.string().trim().max(600).default(""),
      showDemoCredentials: z.boolean(),
      dmcaBadgeUrl: z.string().trim().max(500).default(""),
    })
    .safeParse({
      brandName: formData.get("brandName"),
      teacherName: formData.get("teacherName"),
      teacherTitle: formData.get("teacherTitle") ?? "",
      teacherPhone: formData.get("teacherPhone") ?? "",
      teacherEmail: formData.get("teacherEmail") ?? "",
      teacherLocation: formData.get("teacherLocation") ?? "",
      teacherQuote: formData.get("teacherQuote") ?? "",
      showDemoCredentials: formData.get("showDemoCredentials") === "on",
      dmcaBadgeUrl: formData.get("dmcaBadgeUrl") ?? "",
    });
  if (!parsed.success) {
    return {
      ok: false,
      error: "Vui lòng kiểm tra lại Tên thương hiệu và Tên giáo viên (tối thiểu 2 ký tự).",
    };
  }

  const safeDmcaUrl = normalizeDmcaBadgeUrl(parsed.data.dmcaBadgeUrl);
  if (parsed.data.dmcaBadgeUrl && !safeDmcaUrl) {
    return {
      ok: false,
      error:
        "Link DMCA chưa hợp lệ. Hãy dán đúng đường dẫn dạng https://www.dmca.com/Protection/Status.aspx?ID=...",
    };
  }

  const entries: Array<[string, string]> = [
    ["SITE_BRAND_NAME", parsed.data.brandName],
    ["TEACHER_NAME", parsed.data.teacherName],
    ["TEACHER_TITLE", parsed.data.teacherTitle],
    ["TEACHER_PHONE", parsed.data.teacherPhone],
    ["TEACHER_EMAIL", parsed.data.teacherEmail],
    ["TEACHER_LOCATION", parsed.data.teacherLocation],
    ["TEACHER_QUOTE", parsed.data.teacherQuote],
    ["SHOW_DEMO_CREDENTIALS", parsed.data.showDemoCredentials ? "true" : "false"],
    ["DMCA_BADGE_URL", safeDmcaUrl],
  ];

  await prisma.$transaction([
    ...entries.map(([key, value]) =>
      prisma.appSetting.upsert({
        where: { key },
        update: { value },
        create: { key, value },
      })
    ),
    prisma.user.update({
      where: { id: teacher.id },
      data: { fullName: parsed.data.teacherName },
    }),
  ]);

  revalidatePath("/", "layout");
  revalidatePath("/dang-nhap");
  revalidatePath("/lop-hoc");
  revalidatePath("/quan-tri", "layout");
  revalidatePath("/quan-tri/cai-dat");
  return {
    ok: true,
    message: safeDmcaUrl
      ? "Đã lưu thông tin trang chủ & kích hoạt huy hiệu DMCA Protected!"
      : "Đã lưu thông tin trang chủ thành công!",
  };
}

export async function updateLesson(formData: FormData) {
  await requireTeacher();
  const parsed = z
    .object({
      id: z.string().min(1),
      title: z.string().trim().min(2).max(200),
      order: z.coerce.number().int().min(0).default(0),
      youtubeUrl: z.string().trim().optional().or(z.literal("")),
      summaryMarkdown: z.string().trim().max(20000).default(""),
      isPublic: z.boolean(),
    })
    .safeParse({
      id: formData.get("id"),
      title: formData.get("title"),
      order: formData.get("order") ?? 0,
      youtubeUrl: formData.get("youtubeUrl") ?? "",
      summaryMarkdown: formData.get("summaryMarkdown") ?? "",
      isPublic: formData.get("isPublic") === "on",
    });
  if (!parsed.success) {
    return { ok: false, error: "Tên bài giảng phải có ít nhất 2 ký tự." };
  }

  await prisma.lesson.update({
    where: { id: parsed.data.id },
    data: {
      title: parsed.data.title,
      order: parsed.data.order,
      youtubeUrl: parsed.data.youtubeUrl || null,
      summaryMarkdown: parsed.data.summaryMarkdown,
      isPublic: parsed.data.isPublic,
    },
  });
  revalidatePath("/quan-tri/chuyen-de");
  revalidatePath("/lop-hoc");
  revalidatePath(`/lop-hoc/bai-giang/${parsed.data.id}`);
  revalidatePath("/");
  return { ok: true, message: "Đã lưu thay đổi bài giảng!" };
}

export async function updateQuizSettings(formData: FormData) {
  await requireTeacher();
  const parsed = z
    .object({
      quizId: z.string().min(1),
      title: z.string().trim().min(2).max(200),
      description: z.string().trim().max(1000).default(""),
      durationMinutes: z.coerce.number().int().min(1).max(300).default(45),
      maxAttempts: z.coerce.number().int().min(1).max(50).default(3),
      openAt: z.string().trim().optional().or(z.literal("")),
      closeAt: z.string().trim().optional().or(z.literal("")),
      targetGrade: z.string().trim().max(10).default(""),
      classGroupId: z.string().trim().optional().or(z.literal("")),
      courseId: z.string().trim().optional().or(z.literal("")),
    })
    .safeParse({
      quizId: formData.get("quizId"),
      title: formData.get("title"),
      description: formData.get("description") ?? "",
      durationMinutes: formData.get("durationMinutes") ?? 45,
      maxAttempts: formData.get("maxAttempts") ?? 3,
      openAt: formData.get("openAt") ?? "",
      closeAt: formData.get("closeAt") ?? "",
      targetGrade: formData.get("targetGrade") ?? "",
      classGroupId: formData.get("classGroupId") ?? "",
      courseId: formData.get("courseId") ?? "",
    });
  if (!parsed.success) {
    return {
      ok: false,
      error: "Thông tin đề chưa hợp lệ (tên đề ≥2 ký tự, thời gian 1–300 phút, số lần làm 1–50).",
    };
  }

  await prisma.quiz.update({
    where: { id: parsed.data.quizId },
    data: {
      title: parsed.data.title,
      description: parsed.data.description,
      durationMinutes: parsed.data.durationMinutes,
      maxAttempts: parsed.data.maxAttempts,
      openAt: parsed.data.openAt ? new Date(parsed.data.openAt) : null,
      closeAt: parsed.data.closeAt ? new Date(parsed.data.closeAt) : null,
      targetGrade: parsed.data.targetGrade,
      classGroupId: parsed.data.classGroupId || null,
      courseId: parsed.data.courseId || null,
    },
  });

  const revealMode = String(formData.get("answerRevealMode") || "");
  if (["AUTO", "AFTER_SUBMIT", "AFTER_GRADED", "AFTER_CLOSE"].includes(revealMode)) {
    await prisma.appSetting.upsert({
      where: { key: getQuizRevealSettingKey(parsed.data.quizId) },
      update: { value: revealMode },
      create: { key: getQuizRevealSettingKey(parsed.data.quizId), value: revealMode },
    });
  }

  const shuffleValue = JSON.stringify({
    shuffleQuestions: formData.get("shuffleQuestions") === "on",
    shuffleOptions: formData.get("shuffleOptions") === "on",
  });
  await prisma.appSetting.upsert({
    where: { key: getQuizShuffleSettingKey(parsed.data.quizId) },
    update: { value: shuffleValue },
    create: { key: getQuizShuffleSettingKey(parsed.data.quizId), value: shuffleValue },
  });

  revalidatePath(`/quan-tri/de-thi/${parsed.data.quizId}`);
  revalidatePath(`/lop-hoc/bai-tap/${parsed.data.quizId}`);
  revalidatePath("/quan-tri/de-thi");
  revalidatePath("/lop-hoc");
  return { ok: true, message: "Đã lưu cài đặt đề thi & cấu hình trộn đề!" };
}

// ============ ĐẤU TRƯỜNG GAME (QUIZ.COM MODE) ============

const createGameRoomSchema = z.object({
  quizId: z.string().trim().min(1),
  title: z.string().trim().max(180).optional().default(""),
  mode: z.enum(["CLASSIC", "TEAM_BATTLE", "MILLIONAIRE"]).default("CLASSIC"),
  teamNames: z.string().trim().max(300).optional().default(""),
  secondsPerQuestion: z.coerce.number().int().min(10).max(90).default(25),
});

export async function createGameRoom(formData: FormData) {
  await requireTeacher();

  const parsed = createGameRoomSchema.safeParse({
    quizId: formData.get("quizId"),
    title: formData.get("title") ?? "",
    mode: formData.get("mode") ?? "CLASSIC",
    teamNames: formData.get("teamNames") ?? "",
    secondsPerQuestion: formData.get("secondsPerQuestion") ?? 25,
  });
  if (!parsed.success) {
    redirect("/quan-tri/game?error=invalid");
  }

  const quiz = await prisma.quiz.findUnique({
    where: { id: parsed.data.quizId },
    include: {
      questions: {
        select: {
          id: true,
          questionType: true,
          correctOption: true,
          optionA: true,
          optionB: true,
          optionC: true,
          optionD: true,
        },
      },
    },
  });

  if (!quiz) {
    redirect("/quan-tri/game?error=not_found");
  }

  const playableCount = filterPlayableMcqQuestions(quiz.questions).length;
  if (playableCount === 0) {
    redirect("/quan-tri/game?error=no_mcq");
  }
  if (
    parsed.data.mode === "MILLIONAIRE" &&
    playableCount < MILLIONAIRE_MIN_QUESTIONS
  ) {
    redirect("/quan-tri/game?error=millionaire_min_5");
  }

  const configJson =
    parsed.data.mode === "TEAM_BATTLE"
      ? JSON.stringify({ teams: normalizeTeamNames(parsed.data.teamNames) })
      : "{}";

  const pinCode = await generateUniquePinCode();
  await prisma.gameRoom.create({
    data: {
      pinCode,
      mode: parsed.data.mode,
      quizId: quiz.id,
      title: parsed.data.title || quiz.title,
      status: "OPEN",
      secondsPerQuestion: parsed.data.secondsPerQuestion,
      configJson,
    },
  });

  revalidatePath("/quan-tri/game");
  redirect(`/quan-tri/game/${pinCode}`);
}

export async function toggleGameRoomStatus(formData: FormData) {
  await requireTeacher();

  const parsed = z
    .object({
      id: z.string().trim().min(1),
      status: z.enum(["OPEN", "CLOSED"]),
    })
    .safeParse({
      id: formData.get("id"),
      status: formData.get("status"),
    });
  if (!parsed.success) return { ok: false, error: "Trạng thái phòng chơi không hợp lệ." };

  const existing = await prisma.gameRoom.findUnique({
    where: { id: parsed.data.id },
    select: { id: true, pinCode: true },
  });
  if (!existing) return { ok: false, error: "Không tìm thấy phòng chơi." };

  await prisma.gameRoom.update({
    where: { id: existing.id },
    data: { status: parsed.data.status },
  });

  await invalidateCache(`game-room-state:${existing.pinCode}`);
  revalidatePath("/quan-tri/game");
  revalidatePath(`/quan-tri/game/${existing.pinCode}`);
  revalidatePath(`/choi/${existing.pinCode}`);
  return {
    ok: true,
    message:
      parsed.data.status === "OPEN"
        ? `Đã mở lại phòng PIN ${existing.pinCode}!`
        : `Đã đóng phòng PIN ${existing.pinCode}.`,
  };
}

export async function deleteGameRoom(formData: FormData) {
  await requireTeacher();

  const id = idSchema.safeParse(formData.get("id"));
  const redirectToList = formData.get("redirectToList") === "1";
  if (!id.success) return { ok: false, error: "Không xác định được phòng chơi." };

  const existing = await prisma.gameRoom.findUnique({
    where: { id: id.data },
    select: { pinCode: true },
  });
  if (!existing) return { ok: false, error: "Phòng chơi không tồn tại hoặc đã bị xóa." };

  await prisma.gameRoom.delete({ where: { id: id.data } });

  await invalidateCache(`game-room-state:${existing.pinCode}`);
  revalidatePath("/quan-tri/game");
  revalidatePath(`/quan-tri/game/${existing.pinCode}`);
  revalidatePath(`/choi/${existing.pinCode}`);

  if (redirectToList) {
    redirect("/quan-tri/game");
  }
  return { ok: true, message: `Đã xóa phòng PIN ${existing.pinCode}.` };
}

// ============ KHO BỘ THẺ (GAMEDECK — FLASHCARDS & GHÉP ĐÔI) ============

const gameDeckMetaSchema = z.object({
  title: z.string().trim().min(2, "Tên bộ thẻ tối thiểu 2 ký tự.").max(160),
  targetGrade: z
    .enum(["", "6", "7", "8", "9", "10", "11", "12"])
    .optional()
    .default(""),
  description: z.string().trim().max(320).optional().default(""),
  isPublic: z.boolean().default(true),
});

function parseDeckItemsFromFormData(rawJson: FormDataEntryValue | null) {
  if (typeof rawJson !== "string" || !rawJson.trim()) return [];
  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) return [];
    const candidates: Array<{
      id?: string;
      front: string;
      back: string;
      note?: string;
    }> = [];
    for (const row of parsed) {
      if (!row || typeof row !== "object") continue;
      const obj = row as Record<string, unknown>;
      candidates.push({
        id: typeof obj.id === "string" ? obj.id : undefined,
        front: typeof obj.front === "string" ? obj.front : "",
        back: typeof obj.back === "string" ? obj.back : "",
        note: typeof obj.note === "string" ? obj.note : "",
      });
    }
    return sanitizePairItems(candidates);
  } catch {
    return [];
  }
}

export async function createGameDeck(formData: FormData) {
  await requireTeacher();

  const parsed = gameDeckMetaSchema.safeParse({
    title: formData.get("title"),
    targetGrade: formData.get("targetGrade") ?? "",
    description: formData.get("description") ?? "",
    isPublic: formData.get("isPublic") === "on" || formData.get("isPublic") === "true",
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Thông tin bộ thẻ chưa hợp lệ.",
    };
  }

  const items = parseDeckItemsFromFormData(formData.get("itemsJson"));
  if (items.length < MIN_PAIR_DECK_ITEMS) {
    return {
      ok: false,
      error: `Bộ thẻ cần ít nhất ${MIN_PAIR_DECK_ITEMS} cặp thẻ hợp lệ (có đủ Mặt trước và Mặt sau).`,
    };
  }
  if (items.length > MAX_PAIR_DECK_ITEMS) {
    return {
      ok: false,
      error: `Bộ thẻ tối đa ${MAX_PAIR_DECK_ITEMS} cặp thẻ.`,
    };
  }

  await prisma.gameDeck.create({
    data: {
      title: parsed.data.title,
      deckType: "PAIR",
      targetGrade: parsed.data.targetGrade,
      description: parsed.data.description,
      isPublic: parsed.data.isPublic,
      itemsJson: JSON.stringify(items),
    },
  });

  revalidatePath("/quan-tri/game");
  revalidatePath("/choi");
  return {
    ok: true,
    message: `Đã tạo bộ thẻ "${parsed.data.title}" (${items.length} cặp thẻ)!`,
  };
}

export async function updateGameDeck(formData: FormData) {
  await requireTeacher();

  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return { ok: false, error: "Không xác định được bộ thẻ." };

  const parsed = gameDeckMetaSchema.safeParse({
    title: formData.get("title"),
    targetGrade: formData.get("targetGrade") ?? "",
    description: formData.get("description") ?? "",
    isPublic: formData.get("isPublic") === "on" || formData.get("isPublic") === "true",
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Thông tin bộ thẻ chưa hợp lệ.",
    };
  }

  const items = parseDeckItemsFromFormData(formData.get("itemsJson"));
  if (items.length < MIN_PAIR_DECK_ITEMS) {
    return {
      ok: false,
      error: `Bộ thẻ cần ít nhất ${MIN_PAIR_DECK_ITEMS} cặp thẻ hợp lệ.`,
    };
  }

  const existing = await prisma.gameDeck.findUnique({
    where: { id: id.data },
    select: { id: true, deckType: true },
  });
  if (!existing || existing.deckType !== "PAIR") {
    return { ok: false, error: "Bộ thẻ không tồn tại hoặc không thuộc loại cặp thẻ." };
  }

  await prisma.gameDeck.update({
    where: { id: existing.id },
    data: {
      title: parsed.data.title,
      targetGrade: parsed.data.targetGrade,
      description: parsed.data.description,
      isPublic: parsed.data.isPublic,
      itemsJson: JSON.stringify(items),
    },
  });

  revalidatePath("/quan-tri/game");
  revalidatePath("/choi");
  revalidatePath(`/choi/the-nho/${existing.id}`);
  return {
    ok: true,
    message: `Đã lưu cập nhật bộ thẻ "${parsed.data.title}" (${items.length} cặp)!`,
  };
}

export async function toggleGameDeckPublic(formData: FormData) {
  await requireTeacher();

  const parsed = z
    .object({
      id: z.string().trim().min(1),
      isPublic: z.enum(["true", "false"]),
    })
    .safeParse({
      id: formData.get("id"),
      isPublic: formData.get("isPublic"),
    });
  if (!parsed.success) {
    return { ok: false, error: "Yêu cầu không hợp lệ." };
  }

  const nextPublic = parsed.data.isPublic === "true";
  const existing = await prisma.gameDeck.findUnique({
    where: { id: parsed.data.id },
    select: { id: true, title: true },
  });
  if (!existing) return { ok: false, error: "Không tìm thấy bộ thẻ." };

  await prisma.gameDeck.update({
    where: { id: existing.id },
    data: { isPublic: nextPublic },
  });

  revalidatePath("/quan-tri/game");
  revalidatePath("/choi");
  revalidatePath(`/choi/the-nho/${existing.id}`);
  return {
    ok: true,
    message: nextPublic
      ? `Đã công khai Flashcards "${existing.title}" trên trang /choi!`
      : `Đã ẩn bộ thẻ "${existing.title}" khỏi mục Flashcards công khai.`,
  };
}

export async function deleteGameDeck(formData: FormData) {
  await requireTeacher();

  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return { ok: false, error: "Không xác định được bộ thẻ." };

  const existing = await prisma.gameDeck.findUnique({
    where: { id: id.data },
    select: { id: true, title: true },
  });
  if (!existing) {
    return { ok: false, error: "Bộ thẻ không tồn tại hoặc đã bị xóa." };
  }

  await prisma.gameDeck.delete({ where: { id: existing.id } });

  revalidatePath("/quan-tri/game");
  revalidatePath("/choi");
  revalidatePath(`/choi/the-nho/${existing.id}`);
  return { ok: true, message: `Đã xóa bộ thẻ "${existing.title}".` };
}

const createDeckRoomSchema = z.object({
  deckId: z.string().trim().min(1),
  title: z.string().trim().max(180).optional().default(""),
  pairCount: z.coerce.number().int().min(4).max(10).optional().default(8),
  secondsPerQuestion: z.coerce.number().int().min(15).max(90).optional().default(30),
});

export async function createDeckGameRoom(formData: FormData) {
  await requireTeacher();

  const parsed = createDeckRoomSchema.safeParse({
    deckId: formData.get("deckId"),
    title: formData.get("title") ?? "",
    pairCount: formData.get("pairCount") ?? 8,
    secondsPerQuestion: formData.get("secondsPerQuestion") ?? 30,
  });
  if (!parsed.success) {
    redirect("/quan-tri/game?tab=decks&error=invalid");
  }

  const deck = await prisma.gameDeck.findUnique({
    where: { id: parsed.data.deckId },
    select: { id: true, title: true, deckType: true, itemsJson: true },
  });
  if (!deck) {
    redirect("/quan-tri/game?tab=decks&error=not_found");
  }

  if (deck.deckType === "POEM_FILL") {
    const poemItems = parsePoemFillDeckItems(deck.itemsJson);
    if (poemItems.length < MIN_POEM_FILL_ITEMS) {
      redirect("/quan-tri/game?tab=decks&error=too_few_poems");
    }

    const pinCode = await generateUniquePinCode();
    await prisma.gameRoom.create({
      data: {
        pinCode,
        mode: "POEM_FILL",
        deckId: deck.id,
        title: parsed.data.title || deck.title,
        status: "OPEN",
        secondsPerQuestion: parsed.data.secondsPerQuestion,
        configJson: "{}",
      },
    });

    revalidatePath("/quan-tri/game");
    redirect(`/quan-tri/game/${pinCode}`);
  }

  if (deck.deckType !== "PAIR") {
    redirect("/quan-tri/game?tab=decks&error=not_found");
  }

  const items = parsePairDeckItems(deck.itemsJson);
  if (items.length < MIN_PAIR_DECK_ITEMS) {
    redirect("/quan-tri/game?tab=decks&error=too_few_cards");
  }

  const effectivePairCount = Math.max(
    MIN_PAIR_DECK_ITEMS,
    Math.min(parsed.data.pairCount, items.length, 10)
  );

  const pinCode = await generateUniquePinCode();
  await prisma.gameRoom.create({
    data: {
      pinCode,
      mode: "MATCH_CARDS",
      deckId: deck.id,
      title: parsed.data.title || deck.title,
      status: "OPEN",
      secondsPerQuestion: 0,
      configJson: JSON.stringify({ pairCount: effectivePairCount }),
    },
  });

  revalidatePath("/quan-tri/game");
  redirect(`/quan-tri/game/${pinCode}`);
}

function parsePoemItemsFromFormData(rawJson: FormDataEntryValue | null) {
  if (typeof rawJson !== "string" || !rawJson.trim()) return [];
  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) return [];
    const candidates: Array<{
      id?: string;
      prompt: string;
      template: string;
      answers: string[];
      distractors: string[];
      explanation?: string;
    }> = [];
    for (const row of parsed) {
      if (!row || typeof row !== "object") continue;
      const obj = row as Record<string, unknown>;
      candidates.push({
        id: typeof obj.id === "string" ? obj.id : undefined,
        prompt: typeof obj.prompt === "string" ? obj.prompt : "",
        template: typeof obj.template === "string" ? obj.template : "",
        answers: Array.isArray(obj.answers) ? obj.answers.map(String) : [],
        distractors: Array.isArray(obj.distractors) ? obj.distractors.map(String) : [],
        explanation: typeof obj.explanation === "string" ? obj.explanation : "",
      });
    }
    return sanitizePoemFillItems(candidates);
  } catch {
    return [];
  }
}

export async function createPoemFillDeck(formData: FormData) {
  await requireTeacher();

  const parsed = gameDeckMetaSchema.safeParse({
    title: formData.get("title"),
    targetGrade: formData.get("targetGrade") ?? "",
    description: formData.get("description") ?? "",
    isPublic: false,
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Thông tin bộ Điền thơ chưa hợp lệ.",
    };
  }

  const items = parsePoemItemsFromFormData(formData.get("itemsJson"));
  if (items.length < MIN_POEM_FILL_ITEMS) {
    return {
      ok: false,
      error: `Bộ Điền thơ cần ít nhất ${MIN_POEM_FILL_ITEMS} câu hợp lệ (có chỗ trống ___ khớp số đáp án và ít nhất 1 từ nhiễu).`,
    };
  }
  if (items.length > MAX_POEM_FILL_ITEMS) {
    return { ok: false, error: `Bộ Điền thơ tối đa ${MAX_POEM_FILL_ITEMS} câu.` };
  }

  await prisma.gameDeck.create({
    data: {
      title: parsed.data.title,
      deckType: "POEM_FILL",
      targetGrade: parsed.data.targetGrade,
      description: parsed.data.description,
      isPublic: false,
      itemsJson: JSON.stringify(items),
    },
  });

  revalidatePath("/quan-tri/game");
  return {
    ok: true,
    message: `Đã tạo bộ Điền thơ "${parsed.data.title}" (${items.length} câu)!`,
  };
}

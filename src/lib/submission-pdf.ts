import fs from "fs";
import path from "path";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { formatDateTimeVN, groupQuestionsBySection } from "@/lib/utils";

export interface AttachedPdfFile {
  name: string;
  dataUrl: string;
}

export interface EssayAnswerPayload {
  text?: string;
  fileUrl?: string;
  imageDataUrl?: string;
  imageDataUrls?: string[];
  pdfDataUrl?: string;
  pdfFiles?: AttachedPdfFile[];
  fileName?: string;
}

export type AnyAnswerPayload = "A" | "B" | "C" | "D" | EssayAnswerPayload;

export function getEssayPdfList(essay?: EssayAnswerPayload | null): AttachedPdfFile[] {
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

export function getEssayImageList(essay?: EssayAnswerPayload | null): string[] {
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

export function stripHeavyMediaFromAnswers<T extends Record<string, AnyAnswerPayload>>(
  answers: T
): Record<string, AnyAnswerPayload> {
  const cleaned: Record<string, AnyAnswerPayload> = {};
  for (const [k, v] of Object.entries(answers)) {
    if (typeof v === "string") {
      cleaned[k] = v;
    } else if (v && typeof v === "object") {
      cleaned[k] = {
        text: v.text,
        fileUrl: v.fileUrl,
        fileName: v.fileName,
      };
    }
  }
  return cleaned;
}

export interface BuildSubmissionPdfInput {
  quizTitle: string;
  studentName: string;
  studentUsername: string;
  gradeLabel: string;
  classLabel: string;
  submittedAt: Date;
  questions: Array<{
    id: string;
    order: number;
    sectionTitle: string;
    sectionPassage: string;
    questionType: string;
    maxScore: number;
    contentMarkdown: string;
    correctOption: string;
  }>;
  answers: Record<string, AnyAnswerPayload>;
}

const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const MARGIN = 48;
const CONTENT_WIDTH = A4_WIDTH - MARGIN * 2;

let cachedRegularFont: Uint8Array | null = null;
let cachedBoldFont: Uint8Array | null = null;

function loadFontBytes() {
  if (!cachedRegularFont) {
    cachedRegularFont = fs.readFileSync(
      path.join(process.cwd(), "src/assets/fonts/BeVietnamPro-Regular.ttf")
    );
  }
  if (!cachedBoldFont) {
    cachedBoldFont = fs.readFileSync(
      path.join(process.cwd(), "src/assets/fonts/BeVietnamPro-Bold.ttf")
    );
  }
  return { regular: cachedRegularFont, bold: cachedBoldFont };
}

function cleanMarkdownForPdf(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/\*(.*?)\*/g, "$1")
    .replace(/^>\s?/gm, "")
    .trim();
}

function wrapText(text: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const result: string[] = [];
  const paragraphs = text.replace(/\r\n/g, "\n").split("\n");

  for (const para of paragraphs) {
    if (!para.trim()) {
      result.push("");
      continue;
    }
    const words = para.split(/\s+/);
    let current = "";

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      let width = 0;
      try {
        width = font.widthOfTextAtSize(candidate, fontSize);
      } catch {
        width = candidate.length * fontSize * 0.55;
      }

      if (width <= maxWidth) {
        current = candidate;
      } else {
        if (current) result.push(current);
        current = word;
      }
    }
    if (current) result.push(current);
  }

  return result;
}

function parseDataUrl(dataUrl: string): { mime: string; bytes: Uint8Array } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  return {
    mime: match[1].toLowerCase(),
    bytes: Uint8Array.from(Buffer.from(match[2], "base64")),
  };
}

export async function buildConsolidatedSubmissionPdf(
  input: BuildSubmissionPdfInput
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit);

  const fontBytes = loadFontBytes();
  const fontRegular = await pdfDoc.embedFont(fontBytes.regular, { subset: true });
  const fontBold = await pdfDoc.embedFont(fontBytes.bold, { subset: true });

  let page: PDFPage = pdfDoc.addPage([A4_WIDTH, A4_HEIGHT]);
  let cursorY = A4_HEIGHT - MARGIN;
  let needsFreshPage = false;

  const ensureSpace = (neededHeight: number) => {
    if (needsFreshPage || cursorY - neededHeight < MARGIN) {
      page = pdfDoc.addPage([A4_WIDTH, A4_HEIGHT]);
      cursorY = A4_HEIGHT - MARGIN;
      needsFreshPage = false;
    }
  };

  const drawLines = (
    text: string,
    opts: {
      font?: PDFFont;
      size?: number;
      color?: ReturnType<typeof rgb>;
      indent?: number;
      lineGap?: number;
    } = {}
  ) => {
    const font = opts.font ?? fontRegular;
    const size = opts.size ?? 11;
    const color = opts.color ?? rgb(0.12, 0.14, 0.13);
    const indent = opts.indent ?? 0;
    const lineHeight = size + (opts.lineGap ?? 5);
    const lines = wrapText(text, font, size, CONTENT_WIDTH - indent);

    for (const line of lines) {
      ensureSpace(lineHeight);
      if (line) {
        try {
          page.drawText(line, {
            x: MARGIN + indent,
            y: cursorY - size,
            size,
            font,
            color,
          });
        } catch {
          // Bỏ qua ký tự emoji đặc biệt ngoài bảng mã TTF nếu có
          const safeLine = line.replace(/[^\p{L}\p{N}\p{P}\p{Z}]/gu, "");
          if (safeLine) {
            page.drawText(safeLine, {
              x: MARGIN + indent,
              y: cursorY - size,
              size,
              font,
              color,
            });
          }
        }
      }
      cursorY -= lineHeight;
    }
  };

  // === TIÊU ĐỀ BÀI LÀM ===
  drawLines("BÀI LÀM TỔNG HỢP — LỚP NGỮ VĂN", {
    font: fontBold,
    size: 10,
    color: rgb(0.61, 0.23, 0.18),
  });
  cursorY -= 2;
  drawLines(input.quizTitle, {
    font: fontBold,
    size: 15,
    color: rgb(0.12, 0.14, 0.13),
    lineGap: 6,
  });
  cursorY -= 4;
  drawLines(
    `Học sinh: ${input.studentName} (@${input.studentUsername})   |   ${input.gradeLabel} - ${input.classLabel}`,
    { size: 10, color: rgb(0.35, 0.32, 0.29) }
  );
  drawLines(`Thời điểm nộp bài: ${formatDateTimeVN(input.submittedAt)}`, {
    size: 10,
    color: rgb(0.35, 0.32, 0.29),
  });

  cursorY -= 6;
  page.drawLine({
    start: { x: MARGIN, y: cursorY },
    end: { x: A4_WIDTH - MARGIN, y: cursorY },
    thickness: 1,
    color: rgb(0.85, 0.81, 0.75),
  });
  cursorY -= 14;

  // === TỪNG PHẦN & TỪNG CÂU HỎI ===
  const sections = groupQuestionsBySection(input.questions);

  for (const group of sections) {
    if (group.sectionTitle) {
      ensureSpace(26);
      drawLines(group.sectionTitle, {
        font: fontBold,
        size: 12,
        color: rgb(0.61, 0.23, 0.18),
      });
      cursorY -= 4;
    }

    for (let localIdx = 0; localIdx < group.items.length; localIdx++) {
      const { question: q, globalIndex } = group.items[localIdx];
      const num = group.sectionTitle ? localIdx + 1 : globalIndex + 1;
      const ans = input.answers[q.id];

      ensureSpace(40);
      drawLines(
        `Câu ${num} (${q.questionType === "ESSAY" ? "Tự luận" : "Trắc nghiệm"} - ${q.maxScore} điểm):`,
        {
          font: fontBold,
          size: 11,
          color: rgb(0.18, 0.36, 0.31),
        }
      );
      drawLines(cleanMarkdownForPdf(q.contentMarkdown), {
        size: 10.5,
        color: rgb(0.25, 0.23, 0.2),
        indent: 8,
      });
      cursorY -= 3;

      if (q.questionType === "MCQ") {
        const picked = typeof ans === "string" ? ans : "Chưa chọn";
        const status =
          typeof ans === "string" && ans === q.correctOption
            ? "Chính xác"
            : `Chưa đúng (Đáp án: ${q.correctOption})`;
        drawLines(`→ Trả lời: ${picked}   [${status}]`, {
          font: fontBold,
          size: 10.5,
          indent: 12,
          color:
            typeof ans === "string" && ans === q.correctOption
              ? rgb(0.18, 0.36, 0.31)
              : rgb(0.72, 0.18, 0.15),
        });
      } else {
        const essay: EssayAnswerPayload =
          typeof ans === "object" && ans !== null ? ans : {};

        if (essay.text && essay.text.trim()) {
          drawLines("Bài viết của học sinh:", {
            font: fontBold,
            size: 10,
            indent: 10,
            color: rgb(0.35, 0.32, 0.29),
          });
          drawLines(essay.text.trim(), {
            size: 10.5,
            indent: 12,
            color: rgb(0.1, 0.1, 0.1),
          });
        }

        if (essay.fileUrl && essay.fileUrl.trim()) {
          drawLines(`Link file đính kèm: ${essay.fileUrl.trim()}`, {
            size: 9.5,
            indent: 12,
            color: rgb(0.18, 0.36, 0.31),
          });
        }

        // Nhúng toàn bộ ảnh chụp bài viết tay (hỗ trợ nhiều trang ảnh) vào thẳng file PDF tổng hợp
        const imageList = getEssayImageList(essay);
        for (let imgIdx = 0; imgIdx < imageList.length; imgIdx++) {
          const parsed = parseDataUrl(imageList[imgIdx]);
          if (parsed) {
            try {
              const embedded = parsed.mime.includes("png")
                ? await pdfDoc.embedPng(parsed.bytes)
                : await pdfDoc.embedJpg(parsed.bytes);

              const maxImgWidth = CONTENT_WIDTH - 16;
              const maxImgHeight = 420;
              const scale = Math.min(
                1,
                maxImgWidth / embedded.width,
                maxImgHeight / embedded.height
              );
              const drawW = embedded.width * scale;
              const drawH = embedded.height * scale;

              if (imageList.length > 1) {
                ensureSpace(drawH + 36);
                drawLines(`Ảnh bài viết tay — Trang ${imgIdx + 1}/${imageList.length}:`, {
                  size: 9,
                  indent: 12,
                  color: rgb(0.35, 0.32, 0.29),
                });
              } else {
                ensureSpace(drawH + 20);
              }

              page.drawImage(embedded, {
                x: MARGIN + 8,
                y: cursorY - drawH,
                width: drawW,
                height: drawH,
              });
              cursorY -= drawH + 12;
            } catch {
              drawLines(`[Không thể nhúng ảnh đính kèm #${imgIdx + 1}]`, {
                size: 9.5,
                indent: 12,
                color: rgb(0.7, 0.2, 0.2),
              });
            }
          }
        }

        // Ghép toàn bộ trang từ TẤT CẢ file PDF học sinh đính kèm vào chung 1 file PDF tổng hợp
        const pdfList = getEssayPdfList(essay);
        for (let pdfIdx = 0; pdfIdx < pdfList.length; pdfIdx++) {
          const pdfItem = pdfList[pdfIdx];
          const parsed = parseDataUrl(pdfItem.dataUrl);
          if (parsed) {
            try {
              const attachedPdf = await PDFDocument.load(parsed.bytes, {
                ignoreEncryption: true,
              });
              const copiedPages = await pdfDoc.copyPages(
                attachedPdf,
                attachedPdf.getPageIndices()
              );
              if (copiedPages.length > 0) {
                drawLines(
                  `(Kèm các trang PDF bài làm${
                    pdfList.length > 1 ? ` [${pdfIdx + 1}/${pdfList.length}]` : ""
                  }: ${pdfItem.name} ở trang tiếp theo)`,
                  { size: 9.5, indent: 12, color: rgb(0.18, 0.36, 0.31) }
                );
                for (const cp of copiedPages) {
                  pdfDoc.addPage(cp);
                }
                // Đánh dấu tạo trang A4 mới lười (lazy) khi có nội dung kế tiếp, tránh dư trang trắng ở cuối PDF
                needsFreshPage = true;
              }
            } catch {
              drawLines(`[Không thể ghép file PDF đính kèm: ${pdfItem.name}]`, {
                size: 9.5,
                indent: 12,
                color: rgb(0.7, 0.2, 0.2),
              });
            }
          }
        }

        if (
          !essay.text?.trim() &&
          !essay.fileUrl?.trim() &&
          imageList.length === 0 &&
          pdfList.length === 0
        ) {
          drawLines("(Học sinh chưa trả lời câu này)", {
            size: 10,
            indent: 12,
            color: rgb(0.55, 0.52, 0.48),
          });
        }
      }

      cursorY -= 10;
    }
  }

  return pdfDoc.save();
}

function sanitizeName(name: string, fallback: string): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 90);
  return cleaned || fallback;
}

export async function uploadConsolidatedPdfToDrive(options: {
  pdfBytes: Uint8Array;
  gradeFolder: string;
  classFolder: string;
  examTitle: string;
  studentName: string;
  studentUsername: string;
}): Promise<{ viewUrl: string; fileId: string } | null> {
  const webhookUrl = process.env.DRIVE_UPLOAD_WEBHOOK_URL?.trim();
  const webhookSecret = process.env.DRIVE_UPLOAD_SECRET?.trim();
  if (!webhookUrl || !webhookSecret) return null;

  const examFolder = sanitizeName(options.examTitle, "De-luyen-tap");
  const safeStudent = sanitizeName(options.studentName, options.studentUsername);
  const timeTag = new Date()
    .toISOString()
    .replace(/[-:T]/g, "")
    .slice(0, 12);
  const fileName = `${safeStudent} - ${timeTag}.pdf`;

  const res = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      secret: webhookSecret,
      folderPath: [
        sanitizeName(options.gradeFolder, "Chưa phân khối"),
        sanitizeName(options.classFolder, "Chưa phân lớp"),
        examFolder,
      ],
      fileName,
      mimeType: "application/pdf",
      base64Data: Buffer.from(options.pdfBytes).toString("base64"),
    }),
    redirect: "follow",
  });

  const text = await res.text();
  try {
    const data = JSON.parse(text) as { ok?: boolean; viewUrl?: string; fileId?: string };
    if (data.ok && data.viewUrl && data.fileId) {
      return { viewUrl: data.viewUrl, fileId: data.fileId };
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Helper dùng chung cho cả API submit & auto-finalize quá giờ:
 * đóng gói bài làm thành 1 PDF và đẩy lên thư mục Khối / Lớp / Đề trên Google Drive.
 */
export async function generateAndUploadSubmissionPdf(options: {
  quizTitle: string;
  quizTargetGrade: string;
  studentName: string;
  studentUsername: string;
  classGroup: { gradeLevel: string; classCode: string; name: string } | null;
  submittedAt: Date;
  questions: BuildSubmissionPdfInput["questions"];
  answers: Record<string, AnyAnswerPayload>;
}): Promise<string> {
  if (
    !process.env.DRIVE_UPLOAD_WEBHOOK_URL?.trim() ||
    !process.env.DRIVE_UPLOAD_SECRET?.trim()
  ) {
    return "";
  }

  try {
    const gradeVal = options.classGroup?.gradeLevel || options.quizTargetGrade || "";
    const gradeFolder = gradeVal ? `Khối ${gradeVal}` : "Chưa phân khối";
    const classFolder =
      options.classGroup?.classCode ||
      options.classGroup?.name ||
      "Chưa phân lớp";

    const pdfBytes = await buildConsolidatedSubmissionPdf({
      quizTitle: options.quizTitle,
      studentName: options.studentName,
      studentUsername: options.studentUsername,
      gradeLabel: gradeFolder,
      classLabel: classFolder,
      submittedAt: options.submittedAt,
      questions: options.questions,
      answers: options.answers,
    });

    const uploaded = await uploadConsolidatedPdfToDrive({
      pdfBytes,
      gradeFolder,
      classFolder,
      examTitle: options.quizTitle,
      studentName: options.studentName,
      studentUsername: options.studentUsername,
    });

    return uploaded?.viewUrl ?? "";
  } catch (pdfErr) {
    console.error("Không thể tổng hợp/đẩy file PDF lên Drive:", pdfErr);
    return "";
  }
}

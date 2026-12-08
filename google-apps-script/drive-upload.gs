/**
 * GOOGLE APPS SCRIPT — TỰ ĐỘNG LƯU BÀI LÀM HỌC SINH & SAO LƯU DỮ LIỆU LÊN GOOGLE DRIVE 5 TB
 * Cấu trúc thư mục tự động tạo:
 *   - Bài làm HS: [ROOT_FOLDER_ID] / Khối 12 / 12-A / Tên đề luyện tập / Họ tên HS.pdf
 *   - Sao lưu DB: [My Drive] / QuizzNV-Backups-Private / sao-luu-quizznv-YYYY-MM-DD.json.gz
 *     (TÁCH RIÊNG hoàn toàn khỏi thư mục bài làm, xác minh RIÊNG TƯ TUYỆT ĐỐI)
 *
 * HƯỚNG DẪN CÀI ĐẶT / CẬP NHẬT (3 PHÚT):
 * 1. Mở Google Drive -> tạo thư mục gốc tên "Bai-lam-hoc-sinh" -> mở thư mục đó
 *    và copy mã FOLDER_ID trên thanh địa chỉ (phần sau /folders/...)
 * 2. Vào https://script.google.com -> Dự án mới (hoặc mở dự án cũ để cập nhật)
 * 3. Dán toàn bộ file này vào, thay ROOT_FOLDER_ID và UPLOAD_SECRET bên dưới
 * 4. Bấm Triển khai (Deploy) -> Tùy chọn triển khai mới (hoặc Quản lý các bản triển khai -> Sửa -> Phiên bản mới)
 *    - Loại: Ứng dụng web (Web app)
 *    - Thực thi với tư cách: Tôi (Me)
 *    - Ai có quyền truy cập: Bất kỳ ai (Anyone)
 * 5. Copy URL ứng dụng web (https://script.google.com/macros/s/.../exec)
 * 6. Dán vào .env / Vercel / GitHub Secrets:
 *      DRIVE_UPLOAD_WEBHOOK_URL="https://script.google.com/macros/s/.../exec"
 *      DRIVE_UPLOAD_SECRET="chuoi-bi-mat-giong-UPLOAD_SECRET-ben-duoi"
 */

const ROOT_FOLDER_ID = "DAN_MA_THU_MUC_GOC_TAI_DAY";
const UPLOAD_SECRET = "lop-ngu-van-upload-secret-2026";
// Tùy chọn: điền ID thư mục sao lưu riêng tư; nếu để trống sẽ tự tạo "QuizzNV-Backups-Private" ở gốc My Drive
const BACKUP_FOLDER_ID = "";
const BACKUP_FOLDER_NAME = "QuizzNV-Backups-Private";
const BACKUP_FILE_PATTERN = /^sao-luu-quizznv-.*\.json\.gz$/i;

function getOrCreateSubFolder(parentFolder, folderName) {
  const safeName = String(folderName || "Khac").trim().slice(0, 100);
  const existing = parentFolder.getFoldersByName(safeName);
  if (existing.hasNext()) {
    return existing.next();
  }
  return parentFolder.createFolder(safeName);
}

function enforceStrictPrivate(item) {
  item.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
  const viewers = item.getViewers();
  for (let i = 0; i < viewers.length; i++) {
    try {
      item.removeViewer(viewers[i]);
    } catch (e) {
      // Bỏ qua nếu viewer đã bị gỡ
    }
  }
  const editors = item.getEditors();
  for (let i = 0; i < editors.length; i++) {
    try {
      item.removeEditor(editors[i]);
    } catch (e) {
      // Bỏ qua nếu editor không thể gỡ
    }
  }
}

function getPrivateBackupFolder() {
  const folder =
    BACKUP_FOLDER_ID && String(BACKUP_FOLDER_ID).trim()
      ? DriveApp.getFolderById(String(BACKUP_FOLDER_ID).trim())
      : getOrCreateSubFolder(DriveApp.getRootFolder(), BACKUP_FOLDER_NAME);
  enforceStrictPrivate(folder);
  return folder;
}

function pruneOldBackups(folder, keepLastFiles) {
  if (!keepLastFiles || keepLastFiles < 1) return 0;
  const files = [];
  const iterator = folder.getFiles();
  while (iterator.hasNext()) {
    const f = iterator.next();
    if (BACKUP_FILE_PATTERN.test(f.getName())) {
      files.push(f);
    }
  }
  if (files.length <= keepLastFiles) return 0;

  files.sort(function (a, b) {
    return b.getDateCreated().getTime() - a.getDateCreated().getTime();
  });

  let pruned = 0;
  for (let i = keepLastFiles; i < files.length; i++) {
    files[i].setTrashed(true);
    pruned++;
  }
  return pruned;
}

function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents || "{}");

    if (!payload.secret || payload.secret !== UPLOAD_SECRET) {
      return ContentService.createTextOutput(
        JSON.stringify({ ok: false, error: "Sai mã bảo mật UPLOAD_SECRET" })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    // Luồng riêng cho Sao lưu dữ liệu tự động:
    // - Tách hoàn toàn khỏi ROOT_FOLDER_ID để không kế thừa quyền chia sẻ từ thư mục bài làm
    // - Đọc từ backupBase64 để script cũ không thể vô tình tạo file công khai
    // - Xác minh thực tế quyền PRIVATE và 0 viewer/editor trước khi trả privacyEnforced: true
    if (payload.action === "backup") {
      if (!payload.backupBase64 || typeof payload.backupBase64 !== "string") {
        return ContentService.createTextOutput(
          JSON.stringify({ ok: false, error: "Thiếu dữ liệu backupBase64" })
        ).setMimeType(ContentService.MimeType.JSON);
      }

      const rawName = String(payload.fileName || "sao-luu-quizznv.json.gz")
        .trim()
        .replace(/[\\/]/g, "");
      const backupName = BACKUP_FILE_PATTERN.test(rawName)
        ? rawName
        : "sao-luu-quizznv-" + new Date().toISOString().slice(0, 10) + ".json.gz";

      const backupFolder = getPrivateBackupFolder();
      const backupBytes = Utilities.base64Decode(payload.backupBase64);
      const backupBlob = Utilities.newBlob(backupBytes, "application/gzip", backupName);
      const backupFile = backupFolder.createFile(backupBlob);

      enforceStrictPrivate(backupFile);

      const isStrictlyPrivate =
        backupFile.getSharingAccess() === DriveApp.Access.PRIVATE &&
        backupFile.getViewers().length === 0 &&
        backupFile.getEditors().length === 0;

      if (!isStrictlyPrivate) {
        backupFile.setTrashed(true);
        return ContentService.createTextOutput(
          JSON.stringify({
            ok: false,
            error:
              "Không thể xác nhận quyền riêng tư tuyệt đối cho file sao lưu (thư mục có thể đang chia sẻ với người khác). File tạm đã được chuyển vào thùng rác.",
          })
        ).setMimeType(ContentService.MimeType.JSON);
      }

      const keepLast = Number(payload.keepLastFiles) || 30;
      const prunedCount = pruneOldBackups(
        backupFolder,
        Math.max(7, Math.min(90, keepLast))
      );

      return ContentService.createTextOutput(
        JSON.stringify({
          ok: true,
          privacyEnforced: true,
          fileId: backupFile.getId(),
          fileName: backupFile.getName(),
          folderPath: backupFolder.getName(),
          prunedCount: prunedCount,
        })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    // Luồng chuẩn: Lưu bài làm học sinh (Ảnh / PDF / Word)
    const rootFolder = DriveApp.getFolderById(ROOT_FOLDER_ID);
    const folderPath = Array.isArray(payload.folderPath) ? payload.folderPath : [];

    let targetFolder = rootFolder;
    for (let i = 0; i < folderPath.length; i++) {
      if (folderPath[i] && String(folderPath[i]).trim()) {
        targetFolder = getOrCreateSubFolder(targetFolder, folderPath[i]);
      }
    }

    const bytes = Utilities.base64Decode(payload.base64Data);
    const mimeType = payload.mimeType || "application/octet-stream";
    const fileName = payload.fileName || "bai-lam.jpg";
    const blob = Utilities.newBlob(bytes, mimeType, fileName);

    const file = targetFolder.createFile(blob);
    // Bật quyền xem qua đường link để giáo viên & học sinh xem trước trực tiếp trên web
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

    const fileId = file.getId();
    return ContentService.createTextOutput(
      JSON.stringify({
        ok: true,
        fileId: fileId,
        fileName: file.getName(),
        viewUrl: "https://drive.google.com/file/d/" + fileId + "/view",
        previewUrl: "https://drive.google.com/file/d/" + fileId + "/preview",
        downloadUrl: "https://drive.google.com/uc?export=download&id=" + fileId,
        folderPath: folderPath.join(" / "),
      })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: String(err) })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}

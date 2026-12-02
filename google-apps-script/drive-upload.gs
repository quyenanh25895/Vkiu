/**
 * GOOGLE APPS SCRIPT — TỰ ĐỘNG LƯU BÀI LÀM HỌC SINH LÊN GOOGLE DRIVE 5 TB
 * Cấu trúc thư mục tự động tạo:
 *   [Thư mục gốc] / Khối 12 / 12-A / Tên đề luyện tập / Họ tên HS - Câu X.jpg (hoặc .pdf, .docx)
 *
 * HƯỚNG DẪN CÀI ĐẶT (3 PHÚT):
 * 1. Mở Google Drive -> tạo thư mục gốc tên "Bai-lam-hoc-sinh" -> mở thư mục đó
 *    và copy mã FOLDER_ID trên thanh địa chỉ (phần sau /folders/...)
 * 2. Vào https://script.google.com -> Dự án mới (New project)
 * 3. Xóa code mặc định, dán toàn bộ file này vào, thay ROOT_FOLDER_ID và UPLOAD_SECRET bên dưới
 * 4. Bấm Triển khai (Deploy) -> Tùy chọn triển khai mới (New deployment)
 *    - Chọn loại: Ứng dụng web (Web app)
 *    - Thực thi với tư cách: Tôi (Me)
 *    - Ai có quyền truy cập: Bất kỳ ai (Anyone)
 * 5. Bấm Triển khai -> Cấp quyền cho tài khoản Google của bạn -> Copy URL ứng dụng web (https://script.google.com/macros/s/.../exec)
 * 6. Dán vào file .env (và Vercel Environment Variables):
 *      DRIVE_UPLOAD_WEBHOOK_URL="https://script.google.com/macros/s/.../exec"
 *      DRIVE_UPLOAD_SECRET="chuoi-bi-mat-giong-UPLOAD_SECRET-ben-duoi"
 */

const ROOT_FOLDER_ID = "DAN_MA_THU_MUC_GOC_TAI_DAY";
const UPLOAD_SECRET = "lop-ngu-van-upload-secret-2026";

function getOrCreateSubFolder(parentFolder, folderName) {
  const safeName = String(folderName || "Khac").trim().slice(0, 100);
  const existing = parentFolder.getFoldersByName(safeName);
  if (existing.hasNext()) {
    return existing.next();
  }
  return parentFolder.createFolder(safeName);
}

function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents || "{}");

    if (!payload.secret || payload.secret !== UPLOAD_SECRET) {
      return ContentService.createTextOutput(
        JSON.stringify({ ok: false, error: "Sai mã bảo mật UPLOAD_SECRET" })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    const rootFolder = DriveApp.getFolderById(ROOT_FOLDER_ID);
    const folderPath = Array.isArray(payload.folderPath) ? payload.folderPath : [];

    // Tự động đi qua từng cấp: Khối => Mã lớp => Tên đề (chưa có thì tự tạo)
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

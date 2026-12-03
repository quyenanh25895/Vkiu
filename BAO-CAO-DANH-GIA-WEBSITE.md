# Báo Cáo Đánh Giá Website Lớp Ngữ Văn Online

- **Dự án:** `lop-ngu-van-online` (Website giáo dục cá nhân — Môn Ngữ Văn)
- **Góc nhìn đánh giá:** Giáo viên Ngữ văn lâu năm (trực tiếp giảng dạy, soạn đề theo chương trình GDPT 2018, chấm bài tự luận hằng tuần và trao đổi với phụ huynh)
- **Ngày lập báo cáo:** 03/12/2026
- **Điểm đánh giá tổng thể (mức sẵn sàng dạy thật):** **7.8 / 10**

---

## 1. Nhận Định Tổng Quan

Website được xây dựng rất **đúng nghề giáo** và bám sát đặc thù dạy học môn Ngữ văn nhóm nhỏ tại Việt Nam — điều hiếm thấy ở các nền tảng luyện thi thông thường. Nền tảng giải quyết tốt bài toán lớn nhất của giáo viên dạy thêm cá nhân: **tổ chức lớp kín, lưu trữ giáo án/bài giảng tiết kiệm chi phí (Google Drive + YouTube Unlisted), bóc tách đề nhanh và thu gom bài tự luận gọn gàng**.

Tuy nhiên, để đưa vào vận hành trơn tru với quy mô 30–60+ học sinh thuộc nhiều khối/lớp khác nhau và giảm tối đa áp lực chấm bài cuối tuần cho giáo viên, hệ thống cần khắc phục một số lỗi logic thực chiến và bổ sung các công cụ hỗ trợ chấm chữa – liên kết phụ huynh.

### Bảng Chấm Điểm Chi Tiết Theo Hạng Mục

| Hạng mục đánh giá | Điểm | Nhận xét ngắn |
| :--- | :---: | :--- |
| Bản sắc thẩm mỹ & độ tin cậy với phụ huynh | **9.0 / 10** | Đẹp, ấm áp, đúng chất môn Văn; thiếu ảnh thật của GV & cảm nhận PH. |
| Phù hợp đặc thù đề Ngữ văn (Đọc hiểu + Tự luận) | **8.5 / 10** | Hỗ trợ Ngữ liệu chung/riêng, đếm từ, gộp PDF lên Drive rất xuất sắc. |
| Trải nghiệm học sinh làm bài | **7.0 / 10** | Bị giới hạn 1 ảnh/câu, chưa có xác nhận Nộp bài, chưa chia 2 cột Đọc hiểu. |
| Trải nghiệm giáo viên chấm bài & quản trị | **7.0 / 10** | Nhập đề rất nhanh, nhưng chấm liên tiếp nhiều bài còn tốn thao tác. |
| Độ an toàn vận hành & logic phân lớp | **7.0 / 10** | Thiếu xác nhận khi Xóa, sai bộ lọc "Chưa nộp bài", lộ barem hơi sớm. |
| Kết nối phụ huynh & tuyển sinh | **7.5 / 10** | Có kho tài liệu mở và form tư vấn; thiếu phiếu báo cáo gửi Zalo & đề thử. |

---

## 2. Những Điểm Mạnh Nổi Bật

### 2.1. Thẩm mỹ có hồn, đậm chất Ngữ văn
- Bảng màu giấy ngà (`#F9F5EC`), đỏ son (`#8F2D22`), xanh rêu (`#244F44`), kết hợp bộ chữ `Merriweather` + `Lora` + `Be Vietnam Pro` và khung bìa sách cổ điển (`bookplate-frame`) trong `src/app/globals.css` và `src/app/page.tsx` tạo cảm giác trang nhã như một phòng đọc / tủ sách nghiêm túc.
- Khác biệt rõ rệt so với các trang luyện thi trắc nghiệm công nghiệp, tạo thiện cảm và sự tin tưởng ngay cho phụ huynh khi ghé thăm.

### 2.2. Hiểu sâu cấu trúc đề Ngữ văn hiện đại (GDPT 2018)
- Cơ sở dữ liệu (`prisma/schema.prisma`) hỗ trợ đầy đủ 3 dạng đề: `ESSAY` (Đọc hiểu / Tự luận), `MIXED` (Kết hợp), `MCQ` (Trắc nghiệm).
- Hỗ trợ cả **Ngữ liệu đọc hiểu chung** (`passageMarkdown`) lẫn **chia từng phần/đề con có ngữ liệu riêng** (`sectionTitle`, `sectionPassage`) — cực kỳ phù hợp khi giao đề tổng hợp Đọc hiểu + Nghị luận xã hội + Nghị luận văn học.

### 2.3. Tự động đóng gói toàn bộ bài làm thành 1 file PDF đẩy lên Google Drive
- Đây là điểm sáng giá trị nhất cho giáo viên (`src/lib/submission-pdf.ts`, `src/app/api/quizzes/[id]/submit/route.ts`).
- Học sinh có thể gõ trực tiếp (có bộ đếm số từ tiện viết đoạn văn 200 chữ / bài văn 600 chữ) hoặc chụp ảnh viết tay/đính PDF. Khi nộp, hệ thống gom toàn bộ bài làm thành **1 file PDF duy nhất** hỗ trợ trọn vẹn tiếng Việt có dấu và tự phân loại vào thư mục `Khối / Lớp / Đề` trên Google Drive.
- Giải quyết dứt điểm tình trạng học sinh gửi hàng chục ảnh rời rạc qua Zalo, tránh thất lạc bài và giữ cơ sở dữ liệu Neon luôn nhẹ.

### 2.4. Bộ công cụ soạn đề & đồng bộ giáo án tiết kiệm thời gian
- `src/components/AiExamImporter.tsx`: Cho phép bóc tách đề từ Word (`.docx`), PDF hoặc ảnh chụp theo 2 chế độ: **Trực tiếp (nhanh, không tốn AI)** và **AI Gemini (xử lý tốt file scan/ảnh)**, tách được cả file chứa nhiều đề cùng lúc.
- `src/components/DriveFolderImporter.tsx`: Cho phép ghim cố định 2 thư mục Google Drive (Công khai & Nội bộ) để quét đồng bộ 1 chạm, phân quyền rõ ràng tài liệu miễn phí cho khách và giáo án nội bộ của học sinh.

### 2.5. Mô hình lớp kín an toàn và tối ưu chi phí vận hành
- Không có trang tự đăng ký công khai; giáo viên chủ động cấp tài khoản, gán lớp và khóa tài khoản ngay khi học sinh nghỉ học (`src/app/quan-tri/hoc-sinh/page.tsx`).
- Tận dụng hạ tầng miễn phí/sẵn có (YouTube Unlisted + Google Drive 5TB + Neon PostgreSQL).
- Bảo mật phòng thi cơ bản tốt: không gửi `correctOption` hay `explanationMarkdown` xuống trình duyệt khi đang làm bài (`src/app/lop-hoc/bai-tap/[id]/page.tsx`), có tự động lưu nháp liên tục cả lên server lẫn `localStorage`.

---

## 3. Điểm Yếu & Các Lỗi Thực Chiến Cần Xử Lý Sớm

### 3.1. Nhóm lỗi logic & rủi ro vận hành nghiêm trọng (Ưu tiên xử lý ngay)

| Mức độ | Vấn đề phát hiện | Vị trí trong mã nguồn | Tác động thực tế |
| :---: | :--- | :--- | :--- |
| **Cao** | **Nút Xóa không có hộp thoại xác nhận** | `src/app/quan-tri/de-thi/page.tsx`<br>`src/app/quan-tri/chuyen-de/page.tsx`<br>`src/app/quan-tri/hoc-sinh/page.tsx` | Do database dùng `onDelete: Cascade`, bấm nhầm 1 lần vào *Xóa đề* hoặc *Xóa chuyên đề* sẽ xóa vĩnh viễn toàn bộ bài làm và điểm số của học sinh. |
| **Cao** | **Danh sách "Học sinh chưa nộp bài" lọc sai khối/lớp** | `src/app/quan-tri/thong-ke/page.tsx` | Truy vấn lấy toàn bộ học sinh `isActive: true` mà không lọc theo `targetGrade` / `classGroupId` của đề. Giao đề cho lớp 12A thì học sinh lớp 9 cũng bị báo "chưa nộp". |
| **Cao** | **Lộ hướng dẫn chấm / barem quá sớm** | `src/components/QuizRunner.tsx`<br>`src/app/lop-hoc/bai-lam/[attemptId]/page.tsx` | Hiện ngay `explanationMarkdown` sau khi nộp dù đề cho làm lại nhiều lần (`maxAttempts = 3`) hoặc chưa qua giờ đóng đề (`closeAt`), khiến học sinh dễ nộp nháp lấy đáp án hoặc gửi cho bạn. |
| **Trung bình** | **Thiếu chặn phân lớp ở đường dẫn làm bài** | `src/app/lop-hoc/bai-tap/[id]/page.tsx`<br>`src/app/api/quizzes/[id]/start/route.ts` | Học sinh lớp/khối khác vẫn mở và nộp bài được nếu có đường link trực tiếp (trong khi trang bài giảng đã chặn đúng). |
| **Trung bình** | **Lỗi tự chốt bài quá giờ cho đề Tự luận** | `src/app/api/quizzes/[id]/start/route.ts` | Khi lượt `IN_PROGRESS` hết giờ bị chốt tự động tại API `start`, hệ thống tính điểm như trắc nghiệm thuần, không đặt trạng thái `PENDING_REVIEW` và không tạo PDF cho bài tự luận. |
| **Thấp** | **Hiển thị điểm gây hiểu nhầm** | `src/app/quan-tri/page.tsx`<br>`src/app/quan-tri/actions.ts` | Bảng "Bài nộp gần đây" hiển thị `0.0 đ (0/4)` cho bài tự luận chưa chấm thay vì "Chờ chấm"; bài mini 3–4 điểm bị tự động quy đổi lên thang 10. |

### 3.2. Nhóm bất tiện đối với học sinh khi làm bài Ngữ văn
1. **Chỉ chụp/tải được 1 ảnh cho mỗi câu tự luận** (`src/components/QuizRunner.tsx`): Chọn ảnh mới sẽ ghi đè ảnh cũ. Học sinh viết tay bài Nghị luận văn học/xã hội thường dài **2–4 trang giấy**, buộc phải ghép PDF bên ngoài rất bất tiện.
2. **Không có xác nhận trước khi "Nộp bài"**: Nút Nộp bài đặt trên thanh cố định phía trên; học sinh làm trên điện thoại dễ lỡ tay chạm nhầm khi đang cuộn trang (cũng chưa có cảnh báo `beforeunload` nếu lỡ tắt tab).
3. **Khó đối chiếu Ngữ liệu khi làm bài Đọc hiểu dài**: Ngữ liệu đặt trên cùng, làm đến các câu phía dưới phải cuộn lên xuống liên tục, dễ đứt mạch đọc – viết.
4. **Thiếu nút liên kết từ Bài giảng sang Bài tập**: Ở `src/app/lop-hoc/bai-giang/[id]/page.tsx`, học xong video và tóm tắt lý thuyết chưa có nút chuyển ngay sang đề luyện tập của chuyên đề đó.

### 3.3. Nhóm bất tiện đối với giáo viên & giao diện quản trị
1. **Chấm hàng loạt bài tự luận còn chậm** (`src/app/quan-tri/cham-bai/[attemptId]/page.tsx`):
   - Chưa có nút **"Lưu & Chấm bài tiếp theo"**, buộc phải quay ra bảng điểm tìm bài kế tiếp.
   - Chưa hiển thị **tổng điểm tạm tính theo thời gian thực** khi nhập điểm từng câu.
   - Ô nhận xét riêng từng câu chỉ là thẻ `<input>` 1 dòng — khó góp ý chi tiết nhiều ý hoặc sửa câu chữ.
   - Trang Tổng quan (`src/app/quan-tri/page.tsx`) chưa có thẻ thống kê và hàng đợi tập trung **"Tất cả bài tự luận đang chờ chấm"**.
2. **Chưa hỗ trợ tạo danh sách học sinh hàng loạt**: Đầu năm học có 40–60 học sinh phải nhập tay từng tài khoản và gửi thủ công tên đăng nhập/mật khẩu cho phụ huynh.
3. **Vài chi tiết nội dung & giao diện chưa đồng bộ**:
   - 3 chỉ số nổi bật (`10+ năm`, `10–15 HS`, `92% đạt 8+`) đang cố định cứng trong `src/app/page.tsx`, chưa sửa được ở trang Cài đặt.
   - Trang chủ chưa có ảnh chân dung thật của giáo viên (chỉ hiển thị 2 chữ cái viết tắt).
   - Ở `src/app/quan-tri/cai-dat/page.tsx` còn sót ký tự markdown `*(nên tắt...)*` hiển thị thô ra màn hình.
   - Tông màu và font ở khu `/quan-tri/*` (`#9B3B2E`, `#2F5D50`, `font-literary`) chưa đồng bộ hoàn toàn với hệ thiết kế mới của trang chủ và lớp học (`#8F2D22`, `#244F44`, `font-display`).

---

## 4. Các Tính Năng Nên Triển Khai Thêm

### Nhóm 1 — Ưu tiên cao (Làm ngay, tác động trực tiếp đến dạy học hằng ngày)
1. **Nộp nhiều ảnh viết tay cho 1 câu tự luận (Multi-photo upload)**:
   - Cho phép chọn/chụp liên tiếp 2–6 trang ảnh cho mỗi câu tự luận, xem trước, xóa từng trang, xoay/đổi thứ tự trang rồi gộp tất cả vào 1 file PDF tổng hợp khi nộp.
2. **Nâng cấp "Bàn chấm văn nhanh" cho giáo viên**:
   - Thêm thẻ + danh sách **"Bài tự luận chờ chấm"** ngay trên trang Tổng quan và thanh menu trái.
   - Thêm nút **"Lưu & Chấm bài tiếp theo"**, tự động cộng tổng điểm trực tiếp khi cô nhập điểm thành phần, nâng ô nhận xét từng câu thành `<textarea>`.
   - Xây dựng **Ngân hàng nhận xét mẫu (1 chạm)** (VD: *"Đúng hướng nhưng cần bổ sung dẫn chứng"*, *"Diễn đạt giàu cảm xúc, lập luận chặt chẽ"*, *"Chú ý tách đoạn rõ luận điểm"*).
3. **An toàn vận hành & Kiểm soát công bố đáp án**:
   - Hộp thoại xác nhận trước khi **Nộp bài** và trước khi **Xóa** (Đề / Chuyên đề / Bài giảng / Lớp).
   - Cho phép giáo viên chọn chế độ công bố đáp án/barem theo từng đề: *Hiện ngay sau khi nộp* / *Chỉ hiện sau khi cô chấm xong* / *Chỉ hiện sau thời điểm đóng đề*.
   - Sửa triệt để lỗi lọc lớp ở danh sách "Chưa nộp bài", chặn chéo lớp ở trang làm bài và đồng bộ logic chốt giờ tự luận.

### Nhóm 2 — Ưu tiên trung bình (Nâng tầm chất lượng dạy & giữ chân phụ huynh)
4. **Sổ liên lạc & Phiếu báo kết quả gửi Zalo phụ huynh**:
   - Trang hồ sơ riêng của **từng học sinh**: biểu đồ điểm qua các đề, tỷ lệ hoàn thành bài tập, bài còn thiếu và tổng hợp nhận xét gần nhất.
   - Nút **"Copy tin nhắn báo cáo phụ huynh"** tự sinh mẫu tin chuẩn mực, lịch sự để cô dán gửi Zalo cuối tuần/cuối tháng chỉ trong vài giây.
5. **Màn hình làm bài Đọc hiểu chia 2 cột (Split-view) + Mục tiêu số từ**:
   - Trên máy tính/tablet: cột trái cố định Ngữ liệu để học sinh vừa đối chiếu văn bản vừa trả lời câu hỏi ở cột phải; trên điện thoại có nút nổi bật để mở nhanh Ngữ liệu.
   - Cho phép đặt **định mức số chữ mục tiêu** cho câu viết đoạn/bài văn (VD: 200 chữ → thanh đếm đổi màu xanh khi đạt 180–240 từ).
6. **AI Trợ giảng gợi ý chấm sơ bộ theo barem (chỉ hiển thị cho giáo viên)**:
   - Nút *"AI đọc lướt theo barem"* ngay trong màn hình chấm bài: tự soát lỗi chính tả/diễn đạt, đối chiếu các ý đã đạt/còn thiếu so với barem và đề xuất bản nháp nhận xét. Cô đọc lại, chỉnh theo văn phong riêng và tự chốt điểm — giúp giảm 40–50% thời gian chấm bài cuối tuần.
7. **Nhập học sinh hàng loạt (Excel/CSV) + Nhân bản đề (Duplicate Quiz)**:
   - Tải lên file danh sách lớp để tạo tài khoản loạt và xuất bảng tài khoản (tên đăng nhập + mật khẩu ban đầu) gửi phụ huynh.
   - Nhân bản nhanh 1 đề từ lớp `12-A` sang `12-B` với khung giờ mở/đóng độc lập.

### Nhóm 3 — Ưu tiên mở rộng (Tăng uy tín tuyển sinh & chiều sâu môn Văn)
8. **Góc "Bài Văn Hay / Bảng Vinh Danh" nội bộ**:
   - Cho phép cô chọn ghim các đoạn văn, mở bài hoặc bài viết xuất sắc của học sinh (ẩn danh hoặc ghi tên) làm kho tham khảo thực tế cho cả lớp.
9. **Tối ưu trang chủ tuyển sinh**:
   - Hỗ trợ gắn **ảnh chân dung giáo viên**, cho phép chỉnh 3 chỉ số nổi bật ngay trong trang Cài đặt, bổ sung mục **Cảm nhận phụ huynh – Thành tích học sinh** và nút **Liên hệ Zalo nổi**.
   - Tận dụng trường `Quiz.isPublic` đã có trong `prisma/schema.prisma` để mở **1–2 đề Đọc hiểu trải nghiệm miễn phí** cho phụ huynh/học sinh mới làm thử.
10. **Theo dõi tiến độ học bài giảng, Hỏi đáp & Kho Dẫn Chứng Văn Học**:
    - Học sinh đánh dấu *"Đã xem xong bài giảng"* để cô nắm được tình hình ôn bài ở nhà; bổ sung nút dẫn sang bài tập cuối mỗi bài giảng và khung hỏi đáp ngắn dưới bài giảng/bài chấm.
    - Xây dựng **Kho Dẫn Chứng Nghị luận xã hội & Lí luận văn học** phân loại theo chủ đề (tuổi trẻ, bản lĩnh, lòng nhân ái, giá trị văn chương...) giúp học sinh tra cứu nhanh trước kỳ thi.

---

## 5. Lộ Trình Triển Khai Đề Xuất

### Chặng 1 — Vá lỗi cốt lõi & An toàn vận hành (1–2 buổi)
- [ ] Thêm hộp thoại xác nhận trước khi Xóa (Đề, Chuyên đề, Bài giảng, Lớp) và trước khi Nộp bài.
- [ ] Sửa bộ lọc lớp/khối ở danh sách "Học sinh chưa nộp bài" (`thong-ke/page.tsx`).
- [ ] Bổ sung kiểm tra quyền lớp/khối ở trang làm bài và API `start`; đồng bộ logic tự chốt giờ cho đề tự luận.
- [ ] Hỗ trợ chụp/tải **nhiều ảnh** cho mỗi câu tự luận và gộp tất cả trang vào PDF.
- [ ] Thêm tùy chọn thời điểm công bố đáp án/barem cho từng đề.
- [ ] Sửa lỗi hiển thị điểm `0.0 đ` cho bài chờ chấm ở trang Tổng quan và ký tự thừa ở trang Cài đặt.

### Chặng 2 — Tối ưu thời gian cho giáo viên & Gắn kết phụ huynh (2–3 buổi)
- [ ] Tạo hàng đợi "Bài tự luận chờ chấm" trên Tổng quan + nút "Lưu & Chấm bài tiếp theo".
- [ ] Tự cộng tổng điểm theo thời gian thực, nâng ô nhận xét từng câu thành nhiều dòng + thêm ngân hàng nhận xét nhanh.
- [ ] Xây dựng trang Hồ sơ tiến độ từng học sinh + nút "Copy báo cáo gửi Zalo phụ huynh".
- [ ] Thêm tính năng Nhập học sinh hàng loạt (CSV/Excel) và Nhân bản đề.

### Chặng 3 — Nâng tầm trải nghiệm học Văn & Tuyển sinh (3–4 buổi)
- [ ] Giao diện làm bài Đọc hiểu chia 2 cột (Split-view) + bộ đếm mục tiêu số từ.
- [ ] Tích hợp AI Trợ giảng gợi ý soát lỗi & đối chiếu barem trong màn hình chấm bài của cô.
- [ ] Xây dựng "Góc Bài Văn Hay", nút chuyển từ Bài giảng → Bài tập, theo dõi tiến độ xem video.
- [ ] Đồng bộ bảng màu/font khu Quản trị với trang chủ; bổ sung ảnh giáo viên, chỉnh chỉ số trang chủ, đề trải nghiệm miễn phí và nút Zalo nổi.

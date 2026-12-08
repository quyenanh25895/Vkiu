# Kế Hoạch Nâng Cấp: Trạm Luyện Thi Bộ Thẻ 4 Chế Độ Game (`/choi/the-nho/[deckId]`)

- **Chức năng**: Nâng cấp trang Flashcard đơn giản thành **Trạm Luyện Thi 4 chế độ trò chơi tương tác** (Lật thẻ 3D quẹt trái/phải + Trắc nghiệm Sinh tồn 3 tim + Ghép đôi Tự luyện kỷ lục + Phản xạ Đúng/Sai tốc độ 45s), kèm hệ thống **XP, Cấp độ Thành thạo, Combo lửa, Âm thanh Web Audio, Đọc giọng tiếng Việt TTS, Pháo hoa Confetti và Kỷ lục cá nhân**.
- **Trạng thái**: Hoàn thành 100% (đã review chéo & pass `tsc --noEmit` + `next build`)
- **Ngày lập**: 2026-12-08

---

## 1. Cách Tiếp Cận (Approach)

Tận dụng 100% dữ liệu `GameDeck` (`deckType: "PAIR"`) hiện có trên Supabase — **không cần sửa schema DB, không cài thêm thư viện ngoài nặng**. Toàn bộ 4 chế độ trò chơi tự sinh câu hỏi/bảng ghép từ chính bộ thẻ của cô giáo, lưu tiến độ thành thạo (`knownIds`), XP và kỷ lục từng chế độ vào `localStorage` theo từng `deckId` (tự động kế thừa dữ liệu `v1` cũ).

## 2. Phạm Vi (Scope)

- **Trong phạm vi (In Scope)**:
  1. **Engine dùng chung (`src/lib/deck-study.ts`)**: Lưu/đọc tiến độ & kỷ lục `localStorage`, tính Cấp độ Thành thạo 5 bậc, âm thanh Web Audio API (singleton `AudioContext`), giọng đọc tiếng Việt TTS, bộ sinh câu hỏi 4 đáp án (chống trùng phương án cùng prompt), bộ sinh câu Đúng/Sai và bảng Ghép đôi tự luyện.
  2. **Hiệu ứng Pháo hoa (`src/components/ConfettiBurst.tsx`)**: Canvas thuần tôn trọng `prefers-reduced-motion`.
  3. **Chế độ 1 — Lật thẻ 3D Quẹt trái/phải (`src/components/deck-games/SwipeFlashcardsMode.tsx`)**: Quẹt cảm ứng kiểu Tinder (`ĐÃ THUỘC` / `ÔN LẠI`), nút loa đọc tiếng Việt, phím tắt, đảo mặt, lọc thẻ chưa thuộc.
  4. **Chế độ 2 — Trắc nghiệm Sinh tồn 3 Tim (`src/components/deck-games/SurvivalQuizMode.tsx`)**: 3 trái tim, đồng hồ 12s/câu, Combo x2/x3/x4, tự cập nhật thẻ đã thuộc khi trả lời đúng, màn hình tổng kết + kỷ lục.
  5. **Chế độ 3 — Ghép đôi Tự luyện Kỷ lục (`src/components/deck-games/SoloMatchMode.tsx`)**: Bảng 2 cột tự chơi không cần mã PIN, bấm giây 0,1s, phạt +3s/lần sai, lưu & thông báo phá kỷ lục cá nhân.
  6. **Chế độ 4 — Phản xạ Đúng / Sai 45 giây (`src/components/deck-games/SpeedTrueFalseMode.tsx`)**: Trả lời siêu tốc Đúng/Sai, thưởng +2s mỗi chuỗi 5 câu đúng liên tiếp, liệt kê thẻ sai cuối ván để ôn ngay.
  7. **Tích hợp Hub 4 chế độ (`src/components/FlashcardStudyDeck.tsx`)** và cập nhật mô tả trên `/choi/page.tsx`.
- **Ngoài phạm vi (Out of Scope)**:
  - Không thay đổi bảng DB hay thêm bảng xếp hạng server cho chế độ tự luyện cá nhân (thi đấu cả lớp có BXH server vẫn dùng mã PIN 6 số).

## 3. Lộ Trình Thực Thi (Action Items)

- [x] **Bước 1**: Tạo `src/lib/deck-study.ts` (tiến độ `localStorage` + migration `v1`, Web Audio SFX singleton, TTS, các hàm sinh câu hỏi & bảng ghép an toàn).
- [x] **Bước 2**: Tạo `src/components/ConfettiBurst.tsx` và `src/components/deck-games/SwipeFlashcardsMode.tsx`.
- [x] **Bước 3**: Tạo `src/components/deck-games/SurvivalQuizMode.tsx`.
- [x] **Bước 4**: Tạo `src/components/deck-games/SoloMatchMode.tsx` và `src/components/deck-games/SpeedTrueFalseMode.tsx`.
- [x] **Bước 5**: Nâng cấp `src/components/FlashcardStudyDeck.tsx` thành Trạm 4 chế độ + cập nhật `src/app/choi/page.tsx`.
- [x] **Bước 6**: Chạy subagent review chéo độc lập (`research`), xử lý triệt để toàn bộ 2 Critical, 6 Important và các gợi ý Minor, pass `npx tsc --noEmit` + `npx next build` và cập nhật `[x]` vào file plan này.

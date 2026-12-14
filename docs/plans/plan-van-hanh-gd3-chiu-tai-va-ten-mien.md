# Kế Hoạch Vận Hành GĐ 2 & GĐ 3 (Phần Kỹ Thuật Chịu Tải, Caching & Sẵn Sàng Tên Miền) — QuizzNV

- **Chức năng**: Hoàn thiện toàn bộ phần kỹ thuật có thể triển khai 0đ của Giai đoạn 2 & Giai đoạn 3 trong `Kế hoạch Vận hành & Phát triển Toàn diện - QuizzNV.pdf`: Upstash Redis REST (không cài SDK nặng), Rate Limiting phân tán xuyên Serverless, Cache-aside cho bảng xếp hạng phòng chơi, hỗ trợ IP Cloudflare WAF, cập nhật SEO sitemap/robots và tài liệu hướng dẫn gắn tên miền riêng + Cloudflare + Upstash.
- **Trạng thái**: Đã hoàn thành 100% (Code 0đ sẵn sàng kích hoạt; đã qua Subagent Review chéo, Unit Test, TypeScript & Next.js Build)
- **Ngày lập**: 2026-12-14

---

## 1. Cách Tiếp Cận (Approach)

Sử dụng **Upstash Redis REST API thuần** (0 KB dependency ngoài) kèm fallback tự động về RAM nội bộ khi chưa cấu hình `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`. Nhờ đó hệ thống chạy ngay 0đ không lỗi trên Vercel hiện tại, và khi người dùng dán 2 biến Upstash Free (hoặc trỏ tên miền qua Cloudflare) thì tầng chịu tải phân tán tự động kích hoạt mà không cần sửa code.

## 2. Lộ Trình Thực Thi (Action Items)

- [x] **Bước 1**: Tạo `src/lib/redis.ts` (Upstash REST client có timeout 2.5s + fallback an toàn) và `src/lib/cache.ts` (cache-aside 2 tầng Upstash + L1 RAM có `invalidateCache`).
- [x] **Bước 2**: Nâng cấp `src/lib/rate-limit.ts` (`getClientIp` hỗ trợ `cf-connecting-ip` có cờ `TRUST_CLOUDFLARE_PROXY` chống spoof + `checkRateLimitAsync` phân tán qua Upstash Redis) và áp dụng vào toàn bộ các API công khai/game nhạy cảm (`/consultations`, `/account/password`, `/join`, `/answer`, `/match`, `/lifeline`).
- [x] **Bước 3**: Tích hợp cache TTL ngắn (3s) vào `GET /api/game/[pin]` (invalidate khi đổi trạng thái/xóa phòng) để chịu tải hàng trăm học sinh & màn chiếu poll cùng lúc.
- [x] **Bước 4**: Chuẩn hóa `src/app/robots.ts`, `src/app/sitemap.ts` (fallback `https://quizznv.vercel.app`, `revalidate = 3600` + bổ sung URL Flashcards công khai), cập nhật `.env.example` và tạo hướng dẫn `docs/huong-dan-ten-mien-cloudflare-upstash.md`.
- [x] **Bước 5**: Chạy subagent review chéo độc lập (xử lý toàn bộ 3 Critical, 4 Important, 5 Minor) + Unit Test + `npx tsc --noEmit` + `npx next build` thành công và cập nhật `[x]` hoàn thành.

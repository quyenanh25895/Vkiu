"use client";

import { useEffect } from "react";
import { reportClientError } from "@/lib/error-reporter";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    reportClientError(error, { source: "global-error-boundary" });
  }, [error]);

  return (
    <html lang="vi">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#f9f5ec",
          color: "#1c1917",
          fontFamily: "system-ui, -apple-system, sans-serif",
          padding: "24px",
        }}
      >
        <div
          style={{
            maxWidth: "460px",
            width: "100%",
            backgroundColor: "#fffdf9",
            border: "1px solid #e5dccb",
            borderRadius: "20px",
            padding: "32px 24px",
            textAlign: "center",
            boxShadow: "0 10px 28px -16px rgba(28,25,23,0.16)",
          }}
        >
          <h1 style={{ fontSize: "22px", margin: "0 0 10px" }}>
            Hệ thống đang gặp gián đoạn
          </h1>
          <p style={{ fontSize: "14px", color: "#57534e", lineHeight: 1.6 }}>
            Vui lòng tải lại trang. Nếu sự cố tiếp diễn, hãy báo ngay cho giáo viên phụ trách.
          </p>
          {error.digest && (
            <p style={{ fontSize: "11px", color: "#78716c", fontFamily: "monospace" }}>
              Mã lỗi: {error.digest}
            </p>
          )}
          <div style={{ marginTop: "20px", display: "flex", flexWrap: "wrap", gap: "10px", justifyContent: "center" }}>
            <button
              type="button"
              onClick={() => reset()}
              style={{
                backgroundColor: "#8f2d22",
                color: "#fff",
                border: "none",
                borderRadius: "10px",
                padding: "10px 18px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Thử tải lại
            </button>
            <a
              href="/"
              style={{
                backgroundColor: "#fffdf9",
                color: "#3a332c",
                border: "1px solid #d3c5ae",
                borderRadius: "10px",
                padding: "10px 18px",
                fontWeight: 600,
                textDecoration: "none",
              }}
            >
              Về trang chủ
            </a>
          </div>
        </div>
      </body>
    </html>
  );
}

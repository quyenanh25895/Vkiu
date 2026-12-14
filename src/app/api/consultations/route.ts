import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkRateLimitAsync, getClientIp } from "@/lib/rate-limit";

const consultationSchema = z.object({
  name: z.string().trim().min(2, "Vui lòng nhập họ tên (ít nhất 2 ký tự)").max(120),
  phone: z
    .string()
    .trim()
    .min(9, "Số điện thoại không hợp lệ")
    .max(15, "Số điện thoại không hợp lệ"),
  grade: z.string().trim().max(50).optional().default(""),
  note: z.string().trim().max(1000).optional().default(""),
  // Trường bẫy bot (honeypot) — đặt tên tránh bị trình duyệt autofill cho người thật
  hpFaxCode: z.string().optional().default(""),
});

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const limit = await checkRateLimitAsync({
      key: `consult:${ip}`,
      limit: 5,
      windowMs: 10 * 60 * 1000, // Tối đa 5 lần / 10 phút mỗi IP
    });
    if (!limit.allowed) {
      return NextResponse.json(
        {
          error:
            "Bạn đã gửi yêu cầu tư vấn quá nhiều lần. Vui lòng thử lại sau vài phút.",
        },
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSeconds) },
        }
      );
    }

    const body = await req.json();
    const parsed = consultationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" },
        { status: 400 }
      );
    }

    // Nếu bot tự điền trường honeypot thì trả 201 giả nhưng không lưu vào DB
    if (parsed.data.hpFaxCode.trim().length > 0) {
      return NextResponse.json(
        { id: "ok", message: "Đăng ký tư vấn thành công!" },
        { status: 201 }
      );
    }

    const created = await prisma.consultationRequest.create({
      data: {
        name: parsed.data.name,
        phone: parsed.data.phone,
        grade: parsed.data.grade,
        note: parsed.data.note,
      },
    });

    return NextResponse.json(
      { id: created.id, message: "Đăng ký tư vấn thành công!" },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Có lỗi xảy ra khi gửi thông tin. Vui lòng thử lại." },
      { status: 500 }
    );
  }
}

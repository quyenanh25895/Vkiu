import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const consultationSchema = z.object({
  name: z.string().trim().min(2, "Vui lòng nhập họ tên (ít nhất 2 ký tự)"),
  phone: z
    .string()
    .trim()
    .min(9, "Số điện thoại không hợp lệ")
    .max(15, "Số điện thoại không hợp lệ"),
  grade: z.string().trim().max(50).optional().default(""),
  note: z.string().trim().max(1000).optional().default(""),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = consultationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" },
        { status: 400 }
      );
    }

    const created = await prisma.consultationRequest.create({
      data: parsed.data,
    });

    return NextResponse.json({ id: created.id, message: "Đăng ký tư vấn thành công!" }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Có lỗi xảy ra khi gửi thông tin. Vui lòng thử lại." },
      { status: 500 }
    );
  }
}

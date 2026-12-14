import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getActiveApiUser } from "@/lib/auth-guard";
import { checkRateLimitAsync } from "@/lib/rate-limit";

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Vui lòng nhập mật khẩu hiện tại"),
  newPassword: z
    .string()
    .min(6, "Mật khẩu mới phải có ít nhất 6 ký tự")
    .max(100, "Mật khẩu mới quá dài"),
});

export async function POST(req: Request) {
  const user = await getActiveApiUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập" }, { status: 401 });
  }

  const rate = await checkRateLimitAsync({
    key: `pwd-change:${user.id}`,
    limit: 10,
    windowMs: 15 * 60 * 1000, // Tối đa 10 lần / 15 phút mỗi tài khoản
  });
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error:
          "Bạn đã thao tác đổi mật khẩu quá nhiều lần. Vui lòng thử lại sau ít phút.",
      },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      }
    );
  }

  try {
    const body = await req.json();
    const parsed = changePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" },
        { status: 400 }
      );
    }

    const isMatch = await bcrypt.compare(
      parsed.data.currentPassword,
      user.passwordHash
    );
    if (!isMatch) {
      return NextResponse.json(
        { error: "Mật khẩu hiện tại không chính xác." },
        { status: 400 }
      );
    }

    const newHash = await bcrypt.hash(parsed.data.newPassword, 10);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: newHash },
    });

    return NextResponse.json({ ok: true, message: "Đổi mật khẩu thành công!" });
  } catch {
    return NextResponse.json(
      { error: "Có lỗi xảy ra khi đổi mật khẩu." },
      { status: 500 }
    );
  }
}

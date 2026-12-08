import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveApiUser } from "@/lib/auth-guard";
import { buildFullBackupPayload } from "@/lib/backup-export";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getActiveApiUser();
  if (!user || user.role !== "TEACHER") {
    return NextResponse.json(
      { error: "Không có quyền truy cập" },
      { status: 403 }
    );
  }

  try {
    const payload = await buildFullBackupPayload(prisma);
    const dateTag = new Date().toISOString().slice(0, 10);

    return new NextResponse(JSON.stringify(payload), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="sao-luu-lop-ngu-van-${dateTag}.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[Admin Backup] error:", err);
    return NextResponse.json(
      { error: "Không thể tạo file sao lưu lúc này. Vui lòng thử lại." },
      { status: 500 }
    );
  }
}

import { cache } from "react";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";

const getCachedCurrentUser = cache(async () => {
  const session = await auth();
  if (!session?.user?.id) return null;

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    include: { classGroup: true },
  });

  if (!user || !user.isActive) return { locked: true as const };
  return { locked: false as const, user };
});

export async function requireAuth() {
  const result = await getCachedCurrentUser();
  if (!result) {
    redirect("/dang-nhap");
  }
  if (result.locked) {
    redirect("/dang-nhap?error=locked");
  }
  return result.user;
}

export async function requireTeacher() {
  const user = await requireAuth();
  if (user.role !== "TEACHER") {
    redirect("/lop-hoc?denied=1");
  }
  return user;
}

export async function getActiveApiUser() {
  const session = await auth();
  if (!session?.user?.id) return null;

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    include: { classGroup: true },
  });

  if (!user || !user.isActive) return null;
  return user;
}

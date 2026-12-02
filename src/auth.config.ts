import type { NextAuthConfig } from "next-auth";

export const authConfig = {
  pages: {
    signIn: "/dang-nhap",
  },
  session: {
    strategy: "jwt",
    maxAge: 7 * 24 * 60 * 60, // 7 ngày
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.username = user.username;
        token.classGroupId = user.classGroupId;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as string;
        session.user.username = token.username as string;
        session.user.classGroupId = (token.classGroupId as string | null) ?? null;
      }
      return session;
    },
    authorized({ auth, request: { nextUrl } }) {
      const isLoggedIn = !!auth?.user;
      const role = auth?.user?.role;
      const pathname = nextUrl.pathname;

      if (pathname.startsWith("/quan-tri")) {
        if (!isLoggedIn) return false;
        if (role !== "TEACHER") {
          return Response.redirect(new URL("/lop-hoc?denied=1", nextUrl));
        }
        return true;
      }

      if (pathname.startsWith("/lop-hoc")) {
        if (!isLoggedIn) return false;
        return true;
      }

      if (pathname === "/dang-nhap" && isLoggedIn) {
        const dest = role === "TEACHER" ? "/quan-tri" : "/lop-hoc";
        return Response.redirect(new URL(dest, nextUrl));
      }

      return true;
    },
  },
  providers: [],
} satisfies NextAuthConfig;

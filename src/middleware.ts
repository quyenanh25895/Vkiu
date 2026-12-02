import NextAuth from "next-auth";
import { authConfig } from "./auth.config";

export default NextAuth(authConfig).auth;

export const config = {
  matcher: ["/lop-hoc/:path*", "/quan-tri/:path*", "/dang-nhap"],
};

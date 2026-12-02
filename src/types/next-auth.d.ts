import "next-auth";

declare module "next-auth" {
  interface User {
    role: string;
    username: string;
    classGroupId?: string | null;
  }

  interface Session {
    user: {
      id: string;
      name?: string | null;
      email?: string | null;
      role: string;
      username: string;
      classGroupId: string | null;
    };
  }
}

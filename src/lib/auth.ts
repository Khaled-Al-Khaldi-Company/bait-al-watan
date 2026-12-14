import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { PrismaAdapter } from "@next-auth/prisma-adapter";
import bcrypt from "bcryptjs";
import prisma from "./prisma";

const primaryAdmin = 'admin@bait-al-watan.com';

export const authOptions: NextAuthOptions = {
  adapter: PrismaAdapter(prisma),
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" }
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null;

        const user = await prisma.user.findUnique({
          where: { email: credentials.email.trim().toLowerCase() === primaryAdmin ? primaryAdmin : credentials.email.trim() }
        });

        if (!user) return null;

        const isPasswordValid = await bcrypt.compare(credentials.password, user.password);

        if (!isPasswordValid) return null;

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role
        };
      }
    })
  ],
  callbacks: {
    async jwt({ token, user }) {
      const id = user?.id ?? token.id;
      if (typeof id !== 'string') throw new Error('Invalid session subject');
      const current = await prisma.user.findUnique({
        where: { id },
        select: { id: true, email: true, name: true, role: true },
      });
      if (!current || (current.email.toLowerCase() === primaryAdmin && !user && token.freshAdminLogin !== true)) throw new Error('Inactive session subject');
      return { ...token, ...current, freshAdminLogin: current.email.toLowerCase() === primaryAdmin };
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as any).role = token.role;
        (session.user as any).id = token.id;
      }
      return session;
    }
  },
  session: {
    strategy: "jwt"
  },
  pages: {
    signIn: "/login"
  }
};

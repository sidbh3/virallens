import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { prisma } from "../config/prisma";
import { env } from "../config/env";
import { badRequest, conflict, unauthorized } from "../utils/errors";

export const signupSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
});
export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

export type PublicUser = { id: string; email: string; name: string; createdAt: Date };
export function toPublicUser(u: { id: string; email: string; name: string; createdAt: Date }): PublicUser {
  return { id: u.id, email: u.email, name: u.name, createdAt: u.createdAt };
}

export function signToken(userId: string): string {
  return jwt.sign({ sub: userId }, env.jwtSecret, { expiresIn: env.jwtExpiresIn } as jwt.SignOptions);
}

export async function signup(input: z.infer<typeof signupSchema>): Promise<PublicUser> {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) throw conflict("An account with this email already exists");
  const passwordHash = await bcrypt.hash(input.password, 12);
  const user = await prisma.user.create({ data: { name: input.name, email: input.email, passwordHash } });
  return toPublicUser(user);
}

export async function login(input: z.infer<typeof loginSchema>): Promise<PublicUser> {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  // Same message either way — do not reveal whether the email exists.
  if (!user) throw unauthorized("Invalid email or password");
  const ok = await bcrypt.compare(input.password, user.passwordHash);
  if (!ok) throw unauthorized("Invalid email or password");
  return toPublicUser(user);
}

export async function getUserById(id: string): Promise<PublicUser | null> {
  const user = await prisma.user.findUnique({ where: { id } });
  return user ? toPublicUser(user) : null;
}

export function cookieOptions() {
  // Cross-site deployment (frontend on Vercel, API on Render) needs
  // SameSite=None + Secure in production, otherwise the browser will not
  // send the auth cookie with cross-origin fetch calls. Local dev keeps Lax.
  const crossSite = env.nodeEnv === "production";
  return {
    httpOnly: true,
    secure: crossSite,
    sameSite: (crossSite ? "none" : "lax") as "none" | "lax",
    path: "/",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
}
export function clearCookieOptions() {
  const crossSite = env.nodeEnv === "production";
  return { httpOnly: true, secure: crossSite, sameSite: (crossSite ? "none" : "lax") as "none" | "lax", path: "/" };
}

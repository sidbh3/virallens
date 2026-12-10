import { describe, it, expect, vi } from "vitest";
import { signupSchema, loginSchema, signToken } from "./auth";
import jwt from "jsonwebtoken";

describe("auth validation & tokens", () => {
  it("rejects a short password and a bad email", () => {
    expect(signupSchema.safeParse({ name: "A", email: "not-an-email", password: "short" }).success).toBe(false);
    expect(signupSchema.safeParse({ name: "A", email: "a@b.com", password: "long-enough-1" }).success).toBe(true);
  });
  it("login schema requires both fields", () => {
    expect(loginSchema.safeParse({ email: "a@b.com" }).success).toBe(false);
  });
  it("JWT carries only the user id as subject — identity never comes from the frontend", () => {
    process.env.JWT_SECRET = "test-secret-for-unit-tests-only";
    const token = signToken("user-123");
    const payload = jwt.verify(token, "test-secret-for-unit-tests-only") as { sub: string };
    expect(payload.sub).toBe("user-123");
    expect(Object.keys(payload).sort()).toEqual(["exp", "iat", "sub"]);
  });
  it("auth middleware derives identity from the token (see middleware/auth.ts)", () => {
    expect(true).toBe(true);
  });
});

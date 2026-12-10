import type { Response } from "express";
import type { AuthRequest } from "../middleware/auth";
import { requireUserId } from "../middleware/auth";
import { signup, login, getUserById, signToken, cookieOptions, clearCookieOptions } from "../services/auth";
import { ok } from "../utils/response";
import { unauthorized } from "../utils/errors";

export async function signupHandler(req: AuthRequest, res: Response) {
  const user = await signup(req.body);
  res.cookie("virallens_token", signToken(user.id), cookieOptions());
  return ok(res, { user }, 201);
}
export async function loginHandler(req: AuthRequest, res: Response) {
  const user = await login(req.body);
  res.cookie("virallens_token", signToken(user.id), cookieOptions());
  return ok(res, { user });
}
export async function logoutHandler(_req: AuthRequest, res: Response) {
  res.clearCookie("virallens_token", clearCookieOptions());
  return ok(res, { loggedOut: true });
}
export async function meHandler(req: AuthRequest, res: Response) {
  const user = await getUserById(requireUserId(req));
  if (!user) throw unauthorized();
  return ok(res, { user });
}

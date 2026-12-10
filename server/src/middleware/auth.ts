import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { unauthorized } from "../utils/errors";

export interface AuthRequest extends Request {
  userId?: string;
}

interface JwtPayload {
  sub: string;
}

/** The authenticated user id comes ONLY from the verified JWT (httpOnly
 *  cookie, or Authorization: Bearer for API clients). A userId supplied in
 *  a body/query param is never trusted. */
export function authMiddleware(req: AuthRequest, _res: Response, next: NextFunction) {
  const token =
    req.cookies?.[env.cookieName] ||
    (req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7) : undefined);
  if (!token) return next(unauthorized());
  try {
    const payload = jwt.verify(token, env.jwtSecret) as JwtPayload;
    if (!payload.sub) return next(unauthorized());
    req.userId = payload.sub;
    next();
  } catch {
    return next(unauthorized("Session expired or invalid. Please log in again."));
  }
}

export function requireUserId(req: AuthRequest): string {
  if (!req.userId) throw unauthorized();
  return req.userId;
}

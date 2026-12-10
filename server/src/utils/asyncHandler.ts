import type { NextFunction, Request, Response } from "express";

/**
 * Express 4 does not forward rejected promises from async route handlers to
 * the error-handling middleware — a thrown AppError becomes an unhandled
 * rejection and crashes the Node process (on Render: the instance restarts
 * and the client sees a 502 / Network Error instead of the intended 401).
 * Every async handler must go through this wrapper so errors reach
 * errorHandler and return a proper JSON response.
 */
export function asyncHandler<Req extends Request>(
  fn: (req: Req, res: Response, next: NextFunction) => Promise<unknown>
) {
  return (req: Req, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next);
  };
}

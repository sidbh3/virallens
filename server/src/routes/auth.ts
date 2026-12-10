import { Router } from "express";
import { signupHandler, loginHandler, logoutHandler, meHandler } from "../controllers/authController";
import { authMiddleware } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import { signupSchema, loginSchema } from "../services/auth";
import { asyncHandler } from "../utils/asyncHandler";

export const authRouter = Router();
authRouter.post("/signup", validateBody(signupSchema), asyncHandler(signupHandler));
authRouter.post("/login", validateBody(loginSchema), asyncHandler(loginHandler));
authRouter.post("/logout", asyncHandler(logoutHandler));
authRouter.get("/me", authMiddleware, asyncHandler(meHandler));

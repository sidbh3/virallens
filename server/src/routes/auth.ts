import { Router } from "express";
import { signupHandler, loginHandler, logoutHandler, meHandler } from "../controllers/authController";
import { authMiddleware } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import { signupSchema, loginSchema } from "../services/auth";

export const authRouter = Router();
authRouter.post("/signup", validateBody(signupSchema), signupHandler);
authRouter.post("/login", validateBody(loginSchema), loginHandler);
authRouter.post("/logout", logoutHandler);
authRouter.get("/me", authMiddleware, meHandler);

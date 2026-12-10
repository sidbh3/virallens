import { Router } from "express";
import { authMiddleware } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import { askSchema } from "../services/chat";
import { askHandler, listHandler, messagesHandler, deleteHandler, clearHandler } from "../controllers/chatController";
import { asyncHandler } from "../utils/asyncHandler";

export const chatRouter = Router();
chatRouter.use(authMiddleware);
chatRouter.post("/", validateBody(askSchema), asyncHandler(askHandler));
chatRouter.get("/conversations", asyncHandler(listHandler));
chatRouter.get("/:id/messages", asyncHandler(messagesHandler));
chatRouter.delete("/:id", asyncHandler(deleteHandler));
chatRouter.post("/:id/clear", asyncHandler(clearHandler));

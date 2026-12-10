import { Router } from "express";
import { authMiddleware } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import { askSchema } from "../services/chat";
import { askHandler, listHandler, messagesHandler, deleteHandler, clearHandler } from "../controllers/chatController";

export const chatRouter = Router();
chatRouter.use(authMiddleware);
chatRouter.post("/", validateBody(askSchema), askHandler);
chatRouter.get("/conversations", listHandler);
chatRouter.get("/:id/messages", messagesHandler);
chatRouter.delete("/:id", deleteHandler);
chatRouter.post("/:id/clear", clearHandler);

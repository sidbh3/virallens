import type { Response } from "express";
import type { AuthRequest } from "../middleware/auth";
import { requireUserId } from "../middleware/auth";
import { ok } from "../utils/response";
import { askQuestion, listConversations, getMessages, deleteConversation, clearConversation, assertHasReadyDocuments } from "../services/chat";
import { prisma } from "../config/prisma";

export async function askHandler(req: AuthRequest, res: Response) {
  const userId = requireUserId(req);
  const ready = await prisma.document.count({ where: { userId, status: "READY" } });
  assertHasReadyDocuments(ready);
  const result = await askQuestion(userId, req.body);
  return ok(res, result);
}
export async function listHandler(req: AuthRequest, res: Response) {
  const convs = await listConversations(requireUserId(req));
  return ok(res, { conversations: convs });
}
export async function messagesHandler(req: AuthRequest, res: Response) {
  const messages = await getMessages(requireUserId(req), req.params.id);
  return ok(res, { messages });
}
export async function deleteHandler(req: AuthRequest, res: Response) {
  await deleteConversation(requireUserId(req), req.params.id);
  return ok(res, { deleted: true });
}
export async function clearHandler(req: AuthRequest, res: Response) {
  await clearConversation(requireUserId(req), req.params.id);
  return ok(res, { cleared: true });
}

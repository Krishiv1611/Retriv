import { Router } from "express";
import { authMiddleware } from "@/middlewares/auth.middleware";
import {
  clearChatHistoryHandler,
  deleteChatMessageHandler,
  getChatHistoryHandler,
  sendChatMessageHandler,
} from "@/modules/controllers/chat.controller";

const router = Router();

router.use(authMiddleware);

router.post("/", sendChatMessageHandler);
router.get("/project/:projectId", getChatHistoryHandler);
router.delete("/project/:projectId", clearChatHistoryHandler);
router.delete("/:chatId", deleteChatMessageHandler);

export default router;

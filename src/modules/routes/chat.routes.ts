import { Router, Request, Response, NextFunction } from "express";
import { isValidObjectId } from "mongoose";
import { authMiddleware } from "@/middlewares/auth.middleware";
import { streamChat } from "@/modules/chat/chatService";
import { getProjectById } from "@/modules/controllers/project.controller";

const router = Router();

router.use(authMiddleware);

router.post("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?._id;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    const { projectId, message } = req.body ?? {};
    if (typeof projectId !== "string" || !isValidObjectId(projectId)) {
      return res.status(400).json({ message: "Invalid projectId" });
    }
    if (typeof message !== "string" || !message.trim()) {
      return res
        .status(400)
        .json({ message: "message must be a non-empty string" });
    }

    const project = await getProjectById(projectId, userId);
    if (!project) {
      return res.status(404).json({ message: "Project not found" });
    }

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    const abortController = new AbortController();
    res.on("close", () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    for await (const event of streamChat(
      {
        userId: userId.toString(),
        projectId,
        message: message.trim(),
      },
      { signal: abortController.signal }
    )) {
      if (res.writableEnded) break;
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    }

    if (!res.writableEnded) {
      res.end();
    }
  } catch (error) {
    if (!res.headersSent) {
      return next(error);
    }
    if (!res.writableEnded) {
      res.write(
        `data: ${JSON.stringify({
          type: "error",
          content: "Internal server error",
          done: true,
        })}\n\n`
      );
      res.end();
    }
  }
});

export default router;

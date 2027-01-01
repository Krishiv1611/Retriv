import type { NextFunction, Request, Response } from "express";
import { isValidObjectId, type Types } from "mongoose";
import Chat from "@/models/chatSchema";
import {
  MAX_HISTORY_MESSAGES,
  type HistoryMessage,
} from "@/modules/chat/chatHistory";
import { streamChat } from "@/modules/chat/chatService";
import { getProjectById } from "@/modules/controllers/project.controller";

export type ChatRole = "user" | "assistant";

export interface CreateChatMessageInput {
  userId: string | Types.ObjectId;
  projectId: string | Types.ObjectId;
  role: ChatRole;
  content: string;
  thinking?: string;
}

export async function createChatMessage({
  userId,
  projectId,
  role,
  content,
  thinking = "",
}: CreateChatMessageInput) {
  return Chat.create({ userId, projectId, role, content, thinking });
}

export async function getChatsByProject(
  projectId: string | Types.ObjectId,
  userId: string | Types.ObjectId
) {
  return Chat.find({ projectId, userId }).sort({ createdAt: 1 });
}

// The last messages of the conversation, oldest first.
export async function getRecentChats(
  projectId: string | Types.ObjectId,
  userId: string | Types.ObjectId
) {
  const chats = await Chat.find({ projectId, userId })
    .sort({ createdAt: -1 })
    .limit(MAX_HISTORY_MESSAGES)
    .select("role content")
    .lean<HistoryMessage[]>();
  return chats.reverse();
}

export async function deleteChatsByProject(
  projectId: string | Types.ObjectId,
  userId: string | Types.ObjectId
) {
  return Chat.deleteMany({ projectId, userId });
}

export async function deleteChatMessageById(
  chatId: string | Types.ObjectId,
  userId: string | Types.ObjectId
) {
  return Chat.findOneAndDelete({ _id: chatId, userId });
}

export async function sendChatMessageHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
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

    const trimmedMessage = message.trim();
    // loaded first, so the new question is not part of its own history
    const history = await getRecentChats(projectId, userId);
    const userMessage = await createChatMessage({
      userId,
      projectId,
      role: "user",
      content: trimmedMessage,
    });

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

    let assistantContent = "";
    let thinkingContent = "";
    let streamErrored = false;

    for await (const event of streamChat(
      {
        userId: userId.toString(),
        projectId,
        message: trimmedMessage,
        history,
      },
      { signal: abortController.signal }
    )) {
      if (event.type === "content") {
        assistantContent += event.content;
      } else if (event.type === "thinking") {
        thinkingContent += event.content;
      } else if (event.type === "error") {
        streamErrored = true;
      }

      if (res.writableEnded) break;
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    }

    if (!streamErrored && assistantContent.trim()) {
      await createChatMessage({
        userId,
        projectId,
        role: "assistant",
        content: assistantContent,
        thinking: thinkingContent,
      }).catch((err) => {
        console.error("Failed to save assistant chat message:", err);
      });
    } else if (streamErrored) {
      await deleteChatMessageById(userMessage._id, userId).catch(
        () => undefined
      );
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
}

export async function getChatHistoryHandler(
  req: Request<{ projectId: string }>,
  res: Response,
  next: NextFunction
) {
  try {
    const userId = req.user?._id;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    const { projectId } = req.params;
    if (!isValidObjectId(projectId)) {
      return res.status(400).json({ message: "Invalid projectId" });
    }

    const project = await getProjectById(projectId, userId);
    if (!project) {
      return res.status(404).json({ message: "Project not found" });
    }

    const messages = await getChatsByProject(projectId, userId);
    return res.status(200).json(messages);
  } catch (error) {
    next(error);
  }
}

export async function clearChatHistoryHandler(
  req: Request<{ projectId: string }>,
  res: Response,
  next: NextFunction
) {
  try {
    const userId = req.user?._id;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    const { projectId } = req.params;
    if (!isValidObjectId(projectId)) {
      return res.status(400).json({ message: "Invalid projectId" });
    }

    const project = await getProjectById(projectId, userId);
    if (!project) {
      return res.status(404).json({ message: "Project not found" });
    }

    await deleteChatsByProject(projectId, userId);
    return res.status(200).json({ message: "Chat history cleared" });
  } catch (error) {
    next(error);
  }
}

export async function deleteChatMessageHandler(
  req: Request<{ chatId: string }>,
  res: Response,
  next: NextFunction
) {
  try {
    const userId = req.user?._id;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    const { chatId } = req.params;
    if (!isValidObjectId(chatId)) {
      return res.status(400).json({ message: "Invalid chatId" });
    }

    const deleted = await deleteChatMessageById(chatId, userId);
    if (!deleted) {
      return res.status(404).json({ message: "Message not found" });
    }

    return res.status(200).json({ message: "Message deleted" });
  } catch (error) {
    next(error);
  }
}

import { AIMessage, HumanMessage } from "@langchain/core/messages";
import type { RunnableConfig } from "@langchain/core/runnables";
import { toHistoryMessages, type HistoryMessage } from "@/modules/chat/chatHistory";
import { getLlmErrorMessage } from "@/modules/llm/llmError";
import { createGraphStreamWithRetry } from "@/modules/chat/retryGraph";

export interface ChatRequest {
  userId: string;
  projectId: string;
  message: string;
  history?: HistoryMessage[];
}

export interface ChatResponse {
  type: "content" | "thinking" | "done" | "error";
  content: string;
  done: boolean;
}

function extractMessageText(content: unknown): string {
  if (typeof content === "string") {
    return content;
  }
  if (Array.isArray(content)) {
    return content
      .map((part) =>
        part &&
        typeof part === "object" &&
        "text" in part &&
        typeof part.text === "string"
          ? part.text
          : ""
      )
      .join("");
  }
  return "";
}

export async function* streamChat(
  request: ChatRequest,
  config?: RunnableConfig
): AsyncGenerator<ChatResponse> {
  const { userId, projectId, message, history = [] } = request;
  let inThinking = false;

  try {
    const inputs = {
      messages: [...toHistoryMessages(history), new HumanMessage(message)],
      userId,
      projectId,
    };

    const runConfig: RunnableConfig = {
      ...config,
      configurable: {
        ...config?.configurable,
        userId,
        projectId,
      },
    };

    const stream = createGraphStreamWithRetry(inputs, runConfig);

    for await (const chunk of stream) {
      const msg = Array.isArray(chunk) ? chunk[0] : chunk;
      const isAiMessage =
        msg &&
        (AIMessage.isInstance(msg) ||
          (typeof msg === "object" &&
            "_getType" in msg &&
            typeof msg._getType === "function" &&
            msg._getType() === "ai"));

      if (!isAiMessage) continue;

      const rawContent = extractMessageText(msg.content);
      if (!rawContent) continue;

      const parts = rawContent.split(/(<think>|<\/think>)/g);

      for (const part of parts) {
        if (part === "<think>") {
          inThinking = true;
          continue;
        }
        if (part === "</think>") {
          inThinking = false;
          continue;
        }
        if (!part) continue;

        yield {
          type: inThinking ? "thinking" : "content",
          content: part,
          done: false,
        };
      }
    }

    yield {
      type: "done",
      content: "",
      done: true,
    };
  } catch (error: unknown) {
    console.error("Chat stream error:", error);
    yield {
      type: "error",
      content: getLlmErrorMessage(error),
      done: true,
    };
  }
}

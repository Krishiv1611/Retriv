import { EventEmitter } from "node:events";
import type { RunnableConfig } from "@langchain/core/runnables";
import { streamChat, type ChatRequest } from "@/modules/chat/chatService";

export interface ChatWithRetryInput extends ChatRequest {
  config?: RunnableConfig;
}

/**
 * EventEmitter wrapper around the in-process `streamChat` pipeline
 * (which already performs exponential-backoff retries via `createGraphStreamWithRetry`).
 */
export function chatWithRetry(input: ChatWithRetryInput): EventEmitter {
  const { userId, projectId, message, history, config } = input;
  const resultStream = new EventEmitter();

  queueMicrotask(async () => {
    try {
      for await (const chunk of streamChat({ userId, projectId, message, history }, config)) {
        resultStream.emit("data", chunk);
      }
      resultStream.emit("end");
    } catch (err) {
      resultStream.emit("error", err);
    }
  });

  return resultStream;
}

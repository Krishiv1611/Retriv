import { ChatGoogleGenerativeAI } from "@langchain/google-genai";

export const GEMINI_CHAT_MODEL =
  process.env.GEMINI_MODEL ||
  process.env.GEMINI_VISION_MODEL ||
  "gemini-3.5-flash-lite";

const llmCache = new Map<string, ChatGoogleGenerativeAI>();

export function getGeminiLLM(options?: {
  model?: string;
  temperature?: number;
}): ChatGoogleGenerativeAI {
  const apiKey = process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    throw new Error("GOOGLE_API_KEY is not defined in environment variables.");
  }

  const model = options?.model ?? GEMINI_CHAT_MODEL;
  const temperature = options?.temperature ?? 0.2;
  const cacheKey = `${model}:${temperature}`;

  const cached = llmCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const client = new ChatGoogleGenerativeAI({
    apiKey,
    model,
    temperature,
  });

  llmCache.set(cacheKey, client);
  return client;
}

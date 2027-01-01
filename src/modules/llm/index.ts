import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import LlmSetting from "@/models/llmSettingSchema";
import { createGeminiEmbeddings } from "@/modules/embeddings";
import { LlmUserError } from "@/modules/llm/llmError";
import {
  createLLM,
  type LlmConfig,
  type LlmProvider,
} from "@/modules/llm/providers";
import { decryptText } from "@/utils/encryption";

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

// Simple tasks run on the cheap model, complex ones on the stronger model.
export type LlmTask = "simple" | "complex";

export interface UserLlmConfig extends LlmConfig {
  complexModel: string;
}

// Loads the provider, models and API key the user saved in Settings.
export async function getUserConfig(
  userId: string
): Promise<UserLlmConfig | null> {
  const setting = await LlmSetting.findOne({ userId }).lean<{
    provider: LlmProvider;
    model: string;
    complexModel?: string;
    encryptedKey: string;
  }>();
  if (!setting) return null;

  try {
    return {
      provider: setting.provider,
      model: setting.model,
      complexModel: setting.complexModel || setting.model,
      apiKey: decryptText(setting.encryptedKey, userId),
    };
  } catch (error) {
    console.error("Could not decrypt a saved API key:", error);
    throw new LlmUserError("Your saved API key can't be read. Add it again in Settings.");
  }
}

// The user's own model. Without a saved key, only development uses the server's Gemini key.
export async function getUserLLM(
  userId: string,
  options?: { temperature?: number; task?: LlmTask }
): Promise<BaseChatModel> {
  const config = await getUserConfig(userId);
  if (config) {
    return createLLM({
      provider: config.provider,
      apiKey: config.apiKey,
      model: options?.task === "complex" ? config.complexModel : config.model,
      temperature: options?.temperature,
    });
  }

  if (process.env.NODE_ENV === "production") {
    throw new LlmUserError("Add your API key in Settings first.");
  }
  return getGeminiLLM({ temperature: options?.temperature });
}

// Embeddings always use the same Gemini model, or saved documents can't be found anymore.
// Only the key changes when the user has their own Gemini key.
export async function getUserEmbeddings(userId: string) {
  const config = await getUserConfig(userId);
  return createGeminiEmbeddings(
    config?.provider === "gemini" ? config.apiKey : undefined
  );
}

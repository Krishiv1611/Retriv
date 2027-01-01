import { ChatAnthropic } from "@langchain/anthropic";
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { tool } from "@langchain/core/tools";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { ChatOpenAI } from "@langchain/openai";
import { z } from "zod";

export const LLM_PROVIDERS = [
  "gemini",
  "openai",
  "anthropic",
  "groq",
  "openrouter",
] as const;

export type LlmProvider = (typeof LLM_PROVIDERS)[number];

// Cheap models that can call tools. Preselected only when the user's key has access.
export const DEFAULT_MODELS: Record<LlmProvider, string> = {
  gemini: "gemini-3.5-flash-lite",
  openai: "gpt-6-luna",
  anthropic: "claude-haiku-5-5",
  groq: "openai/gpt-oss-120b",
  openrouter: "nvidia/nemotron-3-ultra-550b-a55b:free",
};

export interface LlmConfig {
  provider: LlmProvider;
  model: string;
  apiKey: string;
  temperature?: number;
  maxRetries?: number;
}

const REQUEST_TIMEOUT_MS = 20000;
// LangChain allows only 4,096 for models it does not know yet
const ANTHROPIC_MAX_TOKENS = 16000;

// These three all speak the OpenAI format, only the address is different
const OPENAI_COMPATIBLE_URLS: Partial<Record<LlmProvider, string>> = {
  openai: "https://api.openai.com/v1",
  groq: "https://api.groq.com/openai/v1",
  openrouter: "https://openrouter.ai/api/v1",
};

// OpenAI and Groq list every model they have, not only the chat ones
const NOT_CHAT_MODEL =
  /embed|whisper|tts|dall-e|image|audio|realtime|transcribe|moderation|guard|sora|davinci|babbage/i;

export function isLlmProvider(value: unknown): value is LlmProvider {
  return LLM_PROVIDERS.includes(value as LlmProvider);
}

export function createLLM(config: LlmConfig): BaseChatModel {
  const { provider, model, apiKey, temperature = 0.2, maxRetries } = config;

  if (provider === "gemini") {
    return new ChatGoogleGenerativeAI({ apiKey, model, temperature, maxRetries });
  }

  // Newer OpenAI and Anthropic models refuse a custom temperature
  if (provider === "anthropic") {
    return new ChatAnthropic({
      apiKey,
      model,
      maxRetries,
      maxTokens: ANTHROPIC_MAX_TOKENS,
      // fixed here, so a server setting can never send keys somewhere else
      anthropicApiUrl: "https://api.anthropic.com",
    });
  }

  return new ChatOpenAI({
    apiKey,
    model,
    maxRetries,
    ...(provider === "openai" ? {} : { temperature }),
    configuration: { baseURL: OPENAI_COMPATIBLE_URLS[provider] },
  });
}

async function fetchModels(url: string, headers: Record<string, string>) {
  const response = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw Object.assign(
      new Error(`Could not load models: ${body.slice(0, 300)}`),
      { status: response.status }
    );
  }

  return response.json() as Promise<{
    data?: Array<{ id: string; supported_parameters?: string[] }>;
    models?: Array<{ name: string; supportedGenerationMethods?: string[] }>;
  }>;
}

// Asks the provider which models this key can use.
export async function listModels(
  provider: LlmProvider,
  apiKey: string
): Promise<string[]> {
  if (provider === "gemini") {
    const { models = [] } = await fetchModels(
      "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000",
      { "x-goog-api-key": apiKey }
    );
    return models
      .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
      .map((m) => m.name.replace(/^models\//, ""))
      .filter((id) => !NOT_CHAT_MODEL.test(id))
      .sort();
  }

  if (provider === "anthropic") {
    const { data = [] } = await fetchModels(
      "https://api.anthropic.com/v1/models?limit=1000",
      { "x-api-key": apiKey, "anthropic-version": "2023-06-01" }
    );
    return data.map((m) => m.id);
  }

  const { data = [] } = await fetchModels(
    `${OPENAI_COMPATIBLE_URLS[provider]}/models`,
    { Authorization: `Bearer ${apiKey}` }
  );
  return data
    .filter((m) =>
      // OpenRouter says which models can call tools, and the agent needs that
      provider === "openrouter"
        ? m.supported_parameters?.includes("tools")
        : !NOT_CHAT_MODEL.test(m.id)
    )
    .map((m) => m.id)
    .sort();
}

// Each provider supports a different way to return JSON in a fixed shape.
export function getStructuredMethod(model: BaseChatModel) {
  return model instanceof ChatOpenAI ? "functionCalling" : "jsonSchema";
}

const pingTool = tool(async () => "pong", {
  name: "ping",
  description: "Checks the connection.",
  schema: z.object({ message: z.string().describe("Any short text") }),
});

// The agent searches documents with tools, so a model that can't call them is useless here.
export async function testModel(config: LlmConfig): Promise<boolean> {
  const model = createLLM({ ...config, maxRetries: 0 });
  const response = await model.bindTools!([pingTool]).invoke(
    "Call the ping tool with the message hello. Do not answer with text.",
    { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) }
  );
  return Boolean(response.tool_calls?.length);
}

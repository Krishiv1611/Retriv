import {
  HumanMessage,
  SystemMessage,
  type BaseMessage,
} from "@langchain/core/messages";
import { getUserConfig, type LlmTask } from "@/modules/llm";
import { createLLM } from "@/modules/llm/providers";

const ROUTER_TIMEOUT_MS = 8000;

const ROUTER_PROMPT = `You sort questions for a document assistant. Do not answer the question. Judge only the new question; the previous one is there to explain it.

Reply with one word:
- simple: greetings, single facts, definitions, dates, names, short summaries.
- complex: comparing, reasoning over several facts, cause and effect, calculations, analysis, long or multi-part requests.`;

// Lets the cheap model decide which model should answer the question.
export async function chooseTask(
  userId: string,
  question: string,
  history: BaseMessage[] = [],
  signal?: AbortSignal
): Promise<LlmTask> {
  const config = await getUserConfig(userId);

  // nothing to choose from, so save the extra call
  if (!config || config.complexModel === config.model) return "simple";

  // "why?" can only be judged together with the question before it
  const previous = [...history]
    .reverse()
    .find((msg) => msg.getType() === "human");
  const input = previous
    ? `Previous question: ${previous.text}\n\nNew question: ${question}`
    : question;

  let task: LlmTask = "simple";
  try {
    const { provider, model, apiKey } = config;
    const router = createLLM({ provider, model, apiKey, temperature: 0, maxRetries: 0 });
    const timeout = AbortSignal.timeout(ROUTER_TIMEOUT_MS);

    const response = await router.invoke(
      [new SystemMessage(ROUTER_PROMPT), new HumanMessage(input)],
      {
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        // without this tag the word "simple" would show up in the chat answer
        tags: ["nostream"],
      }
    );
    if (/\bcomplex\b/i.test(response.text)) task = "complex";
  } catch (error) {
    if (signal?.aborted) throw error;
    console.error("[Model Router] Failed, using the simple model:", error);
  }

  console.log(
    `[Model Router] ${task} -> ${task === "complex" ? config.complexModel : config.model}`
  );
  return task;
}

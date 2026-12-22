import type { RunnableConfig } from "@langchain/core/runnables";
import { graph } from "@/agent-collaboration";
import { isRetryableError, sleep } from "@/utils/retryHelper";

const MAX_RETRIES = 6;
const BASE_DELAY_MS = 3000;
const MAX_DELAY_MS = 30000;

export async function* createGraphStreamWithRetry(
  inputs: Record<string, unknown>,
  config?: RunnableConfig
) {
  let attempt = 0;

  while (attempt <= MAX_RETRIES) {
    let yieldedAny = false;

    try {
      const stream = await graph.stream(inputs, {
        ...config,
        streamMode: "messages",
      });

      for await (const chunk of stream) {
        yieldedAny = true;
        yield chunk;
      }

      return;
    } catch (error) {
      const aborted = config?.signal?.aborted === true;
      const canRetry =
        !aborted && !yieldedAny && isRetryableError(error) && attempt < MAX_RETRIES;

      if (!canRetry) {
        throw error;
      }

      const delay = Math.min(BASE_DELAY_MS * 2 ** attempt, MAX_DELAY_MS);
      console.warn(
        `Graph stream failed (attempt ${attempt + 1}/${MAX_RETRIES}). Retrying in ${delay}ms...`,
        error
      );

      await sleep(delay);
      attempt++;
    }
  }
}

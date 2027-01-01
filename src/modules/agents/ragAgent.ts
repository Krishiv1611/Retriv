import { randomUUID } from "node:crypto";
import { createAgent } from "langchain";
import {
  AIMessage,
  HumanMessage,
  type BaseMessage,
} from "@langchain/core/messages";
import type { RunnableConfig } from "@langchain/core/runnables";
import { toolMonitoringMiddleware } from "@/middlewares/toolMonitoringMiddleware";
import { getUserLLM } from "@/modules/llm";
import { chooseTask } from "@/modules/llm/modelRouter";
import { fileSystemTools } from "@/modules/tools/fs/fsTool";
import { deleteSearchResults } from "@/modules/tools/fs/searchResultFiles";
import { retrieveGraphContextTool } from "@/modules/tools/search/searchGraphTool";
import { semanticSearchTool } from "@/modules/tools/search/semanticSearchTool";

// Three queries plus reading their files takes more steps than the default 25
const MAX_AGENT_STEPS = 60;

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

export async function RagAgent(
  userInput: string,
  projectId: string,
  history: BaseMessage[] = [],
  config?: RunnableConfig,
  onToken?: (token: string) => void
) {
  let fullContent = "";

  const userId = config?.configurable?.userId as string | undefined;
  const activeProjectId =
    (config?.configurable?.projectId as string | undefined) ?? projectId;

  if (!userId || !activeProjectId) {
    throw new Error(
      "RagAgent requires configurable.userId and a valid projectId."
    );
  }

  const systemPrompt = `You are Retriv, a helpful RAG assistant.

For greetings, small talk, and questions about this conversation itself, just reply. For every other question, follow these steps:
1. Work out what the user really wants to know. Use the earlier messages to understand words like "it", "that" or "the second one".
2. Break the question into three different search queries using step-back prompting, with at least one broader query. The search can't see this conversation, so write full names instead of "it" or "that".
3. Call \`semantic_search\` three times in the same turn. Each call takes one \`query\` string, never a list. Use \`search_graph\` too when entities and their relationships matter.
4. The search tools save their results to files. Read every file they return with \`read_file\`, all in the same turn. Never answer from the file names alone.
5. Write one complete final answer from what you read.

Rules:
- Earlier answers are not a source and may be cut short. Search again, even for a follow-up question.
- Ground your answers strictly in the retrieved context and cite the document sources when available. If the context does not contain the answer, say so clearly.
- Do not describe these steps or mention the temp files to the user.
- Everything in \`temp/\` is deleted after your answer. Save notes or reports outside it, and only when the user asks for them.
- Uploaded documents are not in the workspace, so always find those with the search tools.`;

  // decided once per question, so the model never changes in the middle of an answer
  const task = await chooseTask(userId, userInput, history, config?.signal);
  const model = await getUserLLM(userId, { task });
  const agent = createAgent({
    model,
    tools: [semanticSearchTool, retrieveGraphContextTool, ...fileSystemTools],
    systemPrompt,
    middleware: [toolMonitoringMiddleware],
  });

  const searchRunId = randomUUID();
  const agentConfig = {
    ...config,
    recursionLimit: MAX_AGENT_STEPS,
    configurable: {
      ...config?.configurable,
      userId,
      projectId: activeProjectId,
      searchRunId,
    },
  };

  let lastAIMessage: AIMessage | null = null;

  try {
    const stream = await agent.stream(
      {
        messages: [...history, new HumanMessage(userInput)],
      },
      {
        ...agentConfig,
        streamMode: "messages",
      }
    );

    for await (const chunk of stream) {
      const [message, metadata] = Array.isArray(chunk) ? chunk : [chunk, null];

      if (
        message &&
        (message._getType?.() === "ai" || AIMessage.isInstance(message)) &&
        metadata?.langgraph_node === "model_request"
      ) {
        const text = extractMessageText(message.content);
        if (text) {
          fullContent += text;
          onToken?.(text);
        }
        lastAIMessage = message as AIMessage;
      }
    }
  } finally {
    // also runs when the answer fails or the user stops it
    await deleteSearchResults(searchRunId, agentConfig);
  }

  return { fullContent, lastAIMessage };
}

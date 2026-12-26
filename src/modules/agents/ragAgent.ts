import { createAgent } from "langchain";
import { AIMessage, HumanMessage } from "@langchain/core/messages";
import type { RunnableConfig } from "@langchain/core/runnables";
import { toolMonitoringMiddleware } from "@/middlewares/toolMonitoringMiddleware";
import { getGeminiLLM } from "@/modules/llm";
import { retrieveGraphContextTool } from "@/modules/tools/search/searchGraphTool";
import { semanticSearchTool } from "@/modules/tools/search/semanticSearchTool";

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

  const systemPrompt = [
    "You are Retriv, a helpful RAG assistant.",
    "Use `semantic_search` to retrieve relevant document passages and image summaries.",
    "Use `search_graph` to explore entities and relationships in the knowledge graph.",
    "Ground your answers strictly in the retrieved context and cite sources when available. If the context does not contain the answer, say so clearly.",
  ].join(" ");

  const model = getGeminiLLM();
  const agent = createAgent({
    model,
    tools: [semanticSearchTool, retrieveGraphContextTool],
    systemPrompt,
    middleware: [toolMonitoringMiddleware],
  });

  const stream = await agent.stream(
    {
      messages: [new HumanMessage(userInput)],
    },
    {
      ...config,
      configurable: {
        ...config?.configurable,
        userId,
        projectId: activeProjectId,
      },
      streamMode: "messages",
    }
  );

  let lastAIMessage: AIMessage | null = null;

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

  return { fullContent, lastAIMessage };
}

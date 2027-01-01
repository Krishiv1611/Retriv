import { Command, END } from "@langchain/langgraph";
import { AIMessage, type BaseMessage } from "@langchain/core/messages";
import type { RunnableConfig } from "@langchain/core/runnables";
import { RagAgent } from "@/modules/agents/ragAgent";

export interface AgentState {
  messages: BaseMessage[];
  userId: string;
  projectId: string;
  next?: string;
}

function getHumanMessageText(message?: BaseMessage): string {
  if (!message) return "";
  if (typeof message.content === "string") {
    return message.content;
  }
  if (Array.isArray(message.content)) {
    return message.content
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

export async function ragAgentNode(
  state: AgentState,
  config?: RunnableConfig
) {
  const { messages, userId, projectId } = state;

  const lastHumanIndex = messages
    .map((msg) => msg._getType?.())
    .lastIndexOf("human");
  const lastHumanMessage = messages[lastHumanIndex];
  const history = messages.slice(0, Math.max(lastHumanIndex, 0));

  const userInput = getHumanMessageText(lastHumanMessage).trim();
  if (!userInput) {
    return new Command({
      update: {
        messages: [new AIMessage("Please provide a question to search your documents.")],
      },
      goto: END,
    });
  }

  const result = await RagAgent(userInput, projectId, history, {
    ...config,
    configurable: {
      ...config?.configurable,
      userId,
      projectId,
    },
  });

  const aiContent = result?.fullContent ?? "";

  return new Command({
    update: {
      messages: [new AIMessage(aiContent)],
    },
    goto: END,
  });
}

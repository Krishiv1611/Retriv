import { HumanMessage } from "@langchain/core/messages";
import type { RunnableConfig } from "@langchain/core/runnables";
import {
  END,
  MessagesValue,
  START,
  StateGraph,
  StateSchema,
} from "@langchain/langgraph";
import { z } from "zod";
import { ragAgentNode } from "@/agent-collaboration/ragAgentNode";

export const MessagesState = new StateSchema({
  messages: MessagesValue,
  userId: z.string().default(""),
  projectId: z.string().default(""),
  nextNode: z.string().default(""),
});

const workflow = new StateGraph(MessagesState)
  .addNode("ragAgent", ragAgentNode)
  .addEdge(START, "ragAgent")
  .addEdge("ragAgent", END);

export const graph = workflow.compile();

export async function runRagGraph(props: {
  query: string;
  userId: string;
  projectId: string;
  config?: RunnableConfig;
}) {
  const { query, userId, projectId, config } = props;

  return graph.invoke(
    {
      messages: [new HumanMessage(query)],
      userId,
      projectId,
    },
    {
      ...config,
      configurable: {
        ...config?.configurable,
        userId,
        projectId,
      },
    }
  );
}
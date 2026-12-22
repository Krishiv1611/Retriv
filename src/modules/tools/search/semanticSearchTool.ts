import type { RunnableConfig } from "@langchain/core/runnables";
import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { semanticSearchPipeline } from "@/modules/rag-engine/query/semantic-search-pipeline";
import { formatDocumentsAsString } from "@/utils/formatDocToString";

export const semanticSearchTool = tool(
  async ({ query }: { query: string }, config?: RunnableConfig) => {
    const userId = config?.configurable?.userId as string | undefined;
    const projectId = config?.configurable?.projectId as string | undefined;

    if (!userId || !projectId) {
      throw new Error(
        "semantic_search requires configurable.userId and configurable.projectId."
      );
    }

    const vectorData = await semanticSearchPipeline({
      userId,
      projectId,
      query,
    });

    const combined = [
      ...vectorData.retrievedParentDocs,
      ...vectorData.imageSummaries,
    ];

    return formatDocumentsAsString(combined);
  },
  {
    name: "semantic_search",
    description:
      "Performs semantic search across the project's indexed documents and image summaries, returning the most relevant parent passages and visual descriptions.",
    schema: z.object({
      query: z
        .string()
        .describe("The search query to run against the vector database."),
    }),
  }
);

import type { RunnableConfig } from "@langchain/core/runnables";
import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { semanticSearchPipeline } from "@/modules/rag-engine/query/semantic-search-pipeline";
import { saveSearchResults } from "@/modules/tools/fs/searchResultFiles";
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

    return saveSearchResults({
      query,
      content: formatDocumentsAsString(combined),
      count: combined.length,
      config,
    });
  },
  {
    name: "semantic_search",
    description:
      "Performs semantic search across the project's indexed documents and image summaries. The most relevant passages and visual descriptions are saved to a file, and the file name is returned.",
    schema: z.object({
      query: z
        .string()
        .describe("The search query to run against the vector database."),
    }),
  }
);

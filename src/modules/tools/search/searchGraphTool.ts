import type { RunnableConfig } from "@langchain/core/runnables";
import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { graphSearchPipeline } from "@/modules/rag-engine/query/graph-search-pipeline";
import { saveSearchResults } from "@/modules/tools/fs/searchResultFiles";

export const retrieveGraphContextSchema = z.object({
  searchKeywords: z
    .array(z.string())
    .describe(
      "List of main entities, phrases, or keywords extracted from the user prompt to search in the graph."
    ),
});

export const retrieveGraphContextTool = tool(
  async (
    { searchKeywords }: { searchKeywords: string[] },
    config?: RunnableConfig
  ) => {
    const userId = config?.configurable?.userId as string | undefined;
    const projectId = config?.configurable?.projectId as string | undefined;

    if (!userId || !projectId) {
      throw new Error(
        "search_graph requires configurable.userId and configurable.projectId."
      );
    }

    const graphData = await graphSearchPipeline({
      searchKeywords,
      userId,
      projectId,
    });

    // one entity or relationship per line, or a single "No ... found" message
    const isEmpty = /^No .*found/.test(graphData);

    return saveSearchResults({
      query: searchKeywords.join(", "),
      content: graphData,
      count: isEmpty ? 0 : graphData.split("\n").length,
      config,
    });
  },
  {
    name: "search_graph",
    description:
      "Search the Neo4j knowledge graph for entities and their relationships relevant to the user's question. The results are saved to a file, and the file name is returned.",
    schema: retrieveGraphContextSchema,
  }
);

export const searchGraphTool = retrieveGraphContextTool;
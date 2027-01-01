import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import type { RunnableConfig } from "@langchain/core/runnables";
import { getUserFilePath, write_file } from "@/modules/tools/fs/fsTool";

// Every question gets its own temp folder, so two chats never share files
function getTempFolder(searchRunId: string) {
  return `temp/${searchRunId}`;
}

// Saves search results to a file and tells the agent which file to read.
export async function saveSearchResults(props: {
  query: string;
  content: string;
  count: number;
  config?: RunnableConfig;
}): Promise<string> {
  const { query, content, count, config } = props;
  const searchRunId = config?.configurable?.searchRunId as string | undefined;

  if (count === 0) return content;

  if (searchRunId) {
    const filename = `${getTempFolder(searchRunId)}/${randomUUID()}.md`;
    const result = await write_file.invoke(
      { filename, content: `Query: ${query}\n\n${content}` },
      { configurable: config?.configurable }
    );

    if (String(result).startsWith("Successfully")) {
      return `Saved ${count} results for "${query}" to "${filename}". Read it with read_file.`;
    }
    console.error(`[Search Results] ${result}`);
  }

  // The file could not be saved, so give the agent the results directly
  return `Found ${count} results for "${query}":\n\n${content}`;
}

// Deletes the temp files of one question. Saved notes are not touched.
export async function deleteSearchResults(
  searchRunId: string,
  config: RunnableConfig
) {
  try {
    const { fullPath } = getUserFilePath(getTempFolder(searchRunId), config);
    await fs.rm(fullPath, { recursive: true, force: true });
  } catch (error) {
    console.error("[Search Results] Cleanup failed:", error);
  }
}

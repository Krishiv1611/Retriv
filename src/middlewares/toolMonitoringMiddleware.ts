import { createMiddleware } from "langchain";
import { ToolMessage } from "@langchain/core/messages";
import { isGraphInterrupt } from "@langchain/langgraph";
import {
  delete_file,
  edit_file,
  grep,
  ls,
  readFile,
  write_file,
} from "@/modules/tools/fs/fsTool";
import { retrieveGraphContextTool } from "@/modules/tools/search/searchGraphTool";
import { semanticSearchTool } from "@/modules/tools/search/semanticSearchTool";

interface ToolMonitor {
  label: string;
  getInput: (args: Record<string, unknown>) => unknown;
  countResults?: (content: string) => number;
}

// search tools reply with: Saved 6 results for ... or Found 6 results for ...
function countSearchResults(content: string): number {
  return Number(content.match(/^(?:Saved|Found) (\d+) results/)?.[1] ?? 0);
}

// Every tool used by the RagAgent. Add new tools here to monitor them.
const toolMonitors: Record<string, ToolMonitor> = {
  [semanticSearchTool.name]: {
    label: "Semantic Search",
    getInput: (args) => args.query,
    countResults: countSearchResults,
  },
  [retrieveGraphContextTool.name]: {
    label: "Graph Search",
    getInput: (args) => args.searchKeywords,
    countResults: countSearchResults,
  },
  // file tools log only the file name, never the file's content
  [readFile.name]: { label: "Read File", getInput: (args) => args.filename },
  [write_file.name]: { label: "Write File", getInput: (args) => args.filename },
  [edit_file.name]: { label: "Edit File", getInput: (args) => args.filename },
  [delete_file.name]: { label: "Delete File", getInput: (args) => args.filename },
  [ls.name]: { label: "List Files", getInput: (args) => args.directory ?? "." },
  [grep.name]: { label: "Search Files", getInput: (args) => args.pattern },
};

export const toolMonitoringMiddleware = createMiddleware({
  name: "ToolMonitoringMiddleware",
  wrapToolCall: async (request, handler) => {
    const { name, args, id } = request.toolCall;
    const monitor = toolMonitors[name];
    const label = monitor?.label ?? name;
    const startTime = Date.now();

    console.log(
      `[Tool Invoked] ${label}`,
      JSON.stringify(monitor ? monitor.getInput(args) : args)
    );

    try {
      const result = await handler(request);
      const durationMs = Date.now() - startTime;
      const results =
        monitor?.countResults && ToolMessage.isInstance(result)
          ? ` - ${monitor.countResults(result.text)} results`
          : "";

      console.log(`[Tool Completed] ${label} (${durationMs}ms)${results}`);
      return result;
    } catch (error) {
      // the user stopped the answer, or the graph paused: these must go through
      if (request.runtime.signal?.aborted || isGraphInterrupt(error)) {
        throw error;
      }

      const durationMs = Date.now() - startTime;
      console.error(`[Tool Error] ${label} failed after ${durationMs}ms:`, error);

      // Throwing here would stop the whole answer. Tell the model instead,
      // so it can fix its input or use the other tool.
      return new ToolMessage({
        name,
        tool_call_id: id ?? "",
        status: "error",
        content: `${name} failed: ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  },
});

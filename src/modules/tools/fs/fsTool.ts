import { tool } from "@langchain/core/tools";
import { z } from "zod";
import fs from "fs";
import path from "path";

const BASE_DIR = path.resolve(process.cwd(), "public", "rag-agents");

/**
 * Resolves a filename safely inside the project's own directory
 * using `userId` and `projectId` from `config.configurable`.
 */
export function getUserFilePath(filename: string, config: any): { userDir: string; fullPath: string } {
  const userId = config?.configurable?.userId;
  const projectId = config?.configurable?.projectId;
  if (!userId || !projectId) {
    throw new Error("Missing userId or projectId in config.configurable");
  }

  const userDir = path.resolve(BASE_DIR, String(userId), String(projectId));
  if (!fs.existsSync(userDir)) {
    fs.mkdirSync(userDir, { recursive: true });
  }

  const fullPath = path.resolve(userDir, filename);
  if (fullPath !== userDir && !fullPath.startsWith(userDir + path.sep)) {
    throw new Error("Access denied: path traversal detected");
  }

  return { userDir, fullPath };
}

export const readFile = tool(
  async ({ filename }, config: any) => {
    try {
      const { fullPath } = getUserFilePath(filename, config);
      if (!fs.existsSync(fullPath)) {
        return `Error: File "${filename}" does not exist.`;
      }
      const content = fs.readFileSync(fullPath, "utf-8");
      return content;
    } catch (error: any) {
      return `Failed to read file "${filename}": ${error.message}`;
    }
  },
  {
    name: "read_file",
    description: "Read the full contents of a file from the user's workspace directory.",
    schema: z.object({
      filename: z
        .string()
        .describe("Target file path or filename to read. Example: 'notes.md' or '12345.md'."),
    }),
  }
);

export const write_file = tool(
  async ({ filename, content }, config: any) => {
    try {
      const { fullPath } = getUserFilePath(filename, config);
      const dir = path.dirname(fullPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(fullPath, content, "utf-8");
      return `Successfully wrote to "${filename}" (${content.length} characters).`;
    } catch (error: any) {
      return `Failed to write file "${filename}": ${error.message}`;
    }
  },
  {
    name: "write_file",
    description: "Write or overwrite content to a file in the user's workspace directory.",
    schema: z.object({
      filename: z
        .string()
        .describe("Target file path or filename to write. Example: 'reports/report.md' or 'notes.md'."),
      content: z.string().describe("Text or markdown content to write to the file."),
    }),
  }
);

export const ls = tool(
  async ({ directory }, config: any) => {
    try {
      const target = directory || ".";
      const { fullPath } = getUserFilePath(target, config);
      if (!fs.existsSync(fullPath)) {
        return `Directory "${target}" does not exist or is empty.`;
      }
      const files = fs.readdirSync(fullPath);
      return files.length > 0 ? files.join("\n") : "No files found.";
    } catch (error: any) {
      return `Failed to list directory: ${error.message}`;
    }
  },
  {
    name: "ls",
    description: "List all files in the user's workspace directory.",
    schema: z.object({
      directory: z
        .string()
        .optional()
        .describe("Optional subdirectory to list. Defaults to the user root directory."),
    }),
  }
);

export const grep = tool(
  async ({ pattern, filename }, config: any) => {
    try {
      const { userDir } = getUserFilePath(".", config);
      const regex = new RegExp(pattern, "gi");
      const filesToSearch = filename
        ? [getUserFilePath(filename, config).fullPath]
        : fs.readdirSync(userDir).map((f) => path.join(userDir, f));

      const matches: string[] = [];
      for (const filePath of filesToSearch) {
        if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) continue;
        const lines = fs.readFileSync(filePath, "utf-8").split("\n");
        lines.forEach((line, idx) => {
          if (regex.test(line)) {
            matches.push(`${path.basename(filePath)}:${idx + 1}: ${line.trim()}`);
          }
          regex.lastIndex = 0;
        });
      }

      return matches.length > 0 ? matches.join("\n") : `No matches found for "${pattern}".`;
    } catch (error: any) {
      return `Grep failed: ${error.message}`;
    }
  },
  {
    name: "grep",
    description: "Search for a text pattern or regex across files in the user's workspace.",
    schema: z.object({
      pattern: z.string().describe("Text or regular expression pattern to search for."),
      filename: z
        .string()
        .optional()
        .describe("Optional specific filename to search within."),
    }),
  }
);

export const edit_file = tool(
  async ({ filename, oldText, newText }, config: any) => {
    try {
      const { fullPath } = getUserFilePath(filename, config);
      if (!fs.existsSync(fullPath)) {
        return `Error: File "${filename}" does not exist.`;
      }
      const content = fs.readFileSync(fullPath, "utf-8");
      if (!content.includes(oldText)) {
        return `Error: Could not find the specified text in "${filename}".`;
      }
      const updated = content.replace(oldText, () => newText);
      fs.writeFileSync(fullPath, updated, "utf-8");
      return `Successfully edited "${filename}".`;
    } catch (error: any) {
      return `Failed to edit file "${filename}": ${error.message}`;
    }
  },
  {
    name: "edit_file",
    description: "Replace a specific string inside an existing file in the user's workspace.",
    schema: z.object({
      filename: z.string().describe("Target file path or filename to edit."),
      oldText: z.string().describe("Exact text to search for and replace."),
      newText: z.string().describe("Replacement text."),
    }),
  }
);

export const delete_file = tool(
  async ({ filename }, config: any) => {
    try {
      const { fullPath } = getUserFilePath(filename, config);
      if (!fs.existsSync(fullPath)) {
        return `Error: File "${filename}" does not exist.`;
      }
      fs.unlinkSync(fullPath);
      return `Successfully deleted "${filename}".`;
    } catch (error: any) {
      return `Failed to delete file "${filename}": ${error.message}`;
    }
  },
  {
    name: "delete_file",
    description:
      "- Double check filenames before deletion.\n- Only delete files generated during the current task.",
    schema: z.object({
      filename: z
        .string()
        .describe("Target file path or filename to delete. Example: 'reports/report.md' or 'notes.md'."),
    }),
  }
);

export const fileSystemTools = [
  readFile,
  write_file,
  ls,
  grep,
  edit_file,
  delete_file,
];
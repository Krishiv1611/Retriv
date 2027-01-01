import fs from "node:fs/promises";
import path from "node:path";
import type { RunnableConfig } from "@langchain/core/runnables";
import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { HumanMessage } from "@langchain/core/messages";
import { getUserLLM } from "@/modules/llm";

const SUPPORTED_MIME_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
};

const ALLOWED_MIME_TYPES = new Set(Object.values(SUPPORTED_MIME_TYPES));

function getMimeTypeFromPath(imageUrl: string): string | null {
  const cleanPath = imageUrl.split(/[?#]/)[0];
  const ext = path.extname(cleanPath).toLowerCase();
  return SUPPORTED_MIME_TYPES[ext] ?? null;
}

async function fetchRemoteImageAsBase64(
  url: string
): Promise<{ base64: string; mimeType: string }> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Invalid image url (${response.status}): ${url}`);
  }

  const headerType = response.headers
    .get("content-type")
    ?.split(";")[0]
    .trim()
    .toLowerCase();

  const mimeType =
    (headerType && ALLOWED_MIME_TYPES.has(headerType) ? headerType : null) ??
    getMimeTypeFromPath(url);

  if (!mimeType) {
    throw new Error(
      `Unsupported image format from URL. Supported formats: PNG, JPEG, GIF, WEBP.`
    );
  }

  const buffer = await response.arrayBuffer();
  return {
    base64: Buffer.from(buffer).toString("base64"),
    mimeType,
  };
}

function extractTextFromResponse(content: unknown): string {
  if (typeof content === "string") {
    return content.trim();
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
      .join(" ")
      .trim();
  }
  return "";
}

export const readImageTool = tool(
  async ({ imageUrl }: { imageUrl: string }, config?: RunnableConfig) => {
    try {
      const userId = config?.configurable?.userId as string | undefined;
      if (!userId) {
        throw new Error("read_image_tool requires configurable.userId.");
      }
      const model = await getUserLLM(userId);

      const isHttpUrl =
        imageUrl.startsWith("http://") || imageUrl.startsWith("https://");

      let base64Image: string;
      let mimeType: string;

      if (isHttpUrl) {
        const remote = await fetchRemoteImageAsBase64(imageUrl);
        base64Image = remote.base64;
        mimeType = remote.mimeType;
      } else {
        const localMime = getMimeTypeFromPath(imageUrl);
        if (!localMime) {
          throw new Error(
            `Unsupported image format. Supported formats: PNG, JPEG, GIF, WEBP.`
          );
        }
        mimeType = localMime;
        base64Image = (await fs.readFile(imageUrl)).toString("base64");
      }

      const message = new HumanMessage({
        content: [
          {
            type: "text",
            text: "Describe this image concisely for semantic search. Include any visible text, labels, chart values, diagrams, or key facts.",
          },
          {
            type: "image_url",
            image_url: {
              url: `data:${mimeType};base64,${base64Image}`,
            },
          },
        ],
      });

      const response = await model.invoke([message]);
      const summary = extractTextFromResponse(response.content);

      return {
        success: Boolean(summary),
        summary,
      };
    } catch (error) {
      console.error("Image read error:", error);
      return {
        success: false,
        summary: "",
      };
    }
  },
  {
    name: "read_image_tool",
    description:
      "Reads an image from a local file path or HTTP(S) URL and generates a concise text summary of its visual contents.",
    schema: z.object({
      imageUrl: z
        .string()
        .describe("The local file path or HTTP(S) URL of the image to analyze"),
    }),
  }
);

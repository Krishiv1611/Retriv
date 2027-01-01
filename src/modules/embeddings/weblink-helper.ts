import { Document } from "@langchain/core/documents";
import * as cheerio from "cheerio";
import { readImageTool } from "@/modules/tools/image/readImageTool";

const SUPPORTED_IMAGE_EXTENSIONS = [".png", ".jpg", ".jpeg", ".gif", ".webp"];

/**
 * Checks whether an image URL points to a raster format supported by readImageTool.
 */
function isSupportedImageUrl(imageUrl: string): boolean {
  const cleanUrl = imageUrl.split(/[?#]/)[0].toLowerCase();
  return SUPPORTED_IMAGE_EXTENSIONS.some((ext) => cleanUrl.endsWith(ext));
}

/**
 * Passes extracted image URLs to readImageTool and wraps summaries in LangChain Documents.
 */
async function generateImages(
  imageUrls: string[],
  sourceUrl: string,
  userId: string
): Promise<Document[]> {
  const imageSummaries: Document[] = [];

  for (const imageUrl of imageUrls) {
    if (!isSupportedImageUrl(imageUrl)) {
      continue;
    }

    try {
      const { success, summary } = await readImageTool.invoke(
        { imageUrl },
        { configurable: { userId } }
      );

      if (success && summary) {
        imageSummaries.push(
          new Document({
            pageContent: summary,
            metadata: {
              sourceUrl,
              imageUrl,
              docType: "image_summary",
            },
          })
        );
      }
    } catch (error) {
      console.error(`Failed to summarize web image (${imageUrl}):`, error);
    }
  }

  return imageSummaries;
}

/**
 * Scrapes images and HTML tables from an array of web page URLs,
 * summarizes supported images via readImageTool, and returns LangChain Documents.
 */
export async function loadImagesAndTablesFromWebPages(
  urls: string[],
  userId: string
): Promise<{
  imageSummaries: Document[];
  tables: Document[];
}> {
  const allImageSummaries: Document[] = [];
  const allTables: Document[] = [];

  for (const pageUrl of urls) {
    try {
      const response = await fetch(pageUrl);
      if (!response.ok) {
        throw new Error(`Failed to fetch page (${response.status}): ${pageUrl}`);
      }
      const html = await response.text();
      const $ = cheerio.load(html);

      // 1. Extract and resolve all HTTP(S) image URLs on the page
      const imageUrlSet = new Set<string>();
      $("img").each((_, element) => {
        const src = $(element).attr("src");
        if (!src) return;

        try {
          const parsed = new URL(src, pageUrl);
          if (parsed.protocol === "http:" || parsed.protocol === "https:") {
            imageUrlSet.add(parsed.href);
          }
        } catch {
          // Skip malformed URLs
        }
      });

      const summaries = await generateImages(
        Array.from(imageUrlSet),
        pageUrl,
        userId
      );
      allImageSummaries.push(...summaries);

      // 2. Extract HTML tables into structured text Documents
      $("table").each((tableIdx, tableEl) => {
        const rows: string[] = [];

        $(tableEl)
          .find("tr")
          .each((_, trEl) => {
            const cells: string[] = [];
            $(trEl)
              .find("th, td")
              .each((__, cellEl) => {
                const cellText = $(cellEl).text().trim().replace(/\s+/g, " ");
                if (cellText) cells.push(cellText);
              });

            if (cells.length > 0) {
              rows.push(`| ${cells.join(" | ")} |`);
            }
          });

        if (rows.length >= 2) {
          allTables.push(
            new Document({
              pageContent: rows.join("\n"),
              metadata: {
                sourceUrl: pageUrl,
                tableIndex: tableIdx + 1,
                docType: "web_table",
              },
            })
          );
        }
      });
    } catch (error) {
      console.error(`Error extracting media from web page (${pageUrl}):`, error);
    }
  }

  return {
    imageSummaries: allImageSummaries,
    tables: allTables,
  };
}

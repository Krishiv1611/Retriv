import fs from "node:fs";
import path from "node:path";
import { deflateSync } from "node:zlib";
import { Document } from "@langchain/core/documents";
import type * as PdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs" with {
  "resolution-mode": "import",
};
import { readImageTool } from "@/modules/tools/image/readImageTool";

interface ExtractedImage {
  pageNum: number;
  imagePath: string;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);

  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);

  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodeRgbaToPng(
  width: number,
  height: number,
  rgba: Uint8Array | Uint8ClampedArray
): Buffer {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);

  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter type: None
    const srcStart = y * stride;
    raw.set(rgba.subarray(srcStart, srcStart + stride), rowStart + 1);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function toRgbaBuffer(
  width: number,
  height: number,
  data: Uint8Array | Uint8ClampedArray
): Uint8Array | null {
  const pixelCount = width * height;
  if (data.length === pixelCount * 4) {
    return data instanceof Uint8Array ? data : new Uint8Array(data);
  }

  const rgba = new Uint8Array(pixelCount * 4);
  if (data.length === pixelCount * 3) {
    for (let src = 0, dst = 0; src < data.length; src += 3, dst += 4) {
      rgba[dst] = data[src];
      rgba[dst + 1] = data[src + 1];
      rgba[dst + 2] = data[src + 2];
      rgba[dst + 3] = 255;
    }
    return rgba;
  }

  if (data.length === pixelCount) {
    for (let src = 0, dst = 0; src < data.length; src++, dst += 4) {
      const gray = data[src];
      rgba[dst] = gray;
      rgba[dst + 1] = gray;
      rgba[dst + 2] = gray;
      rgba[dst + 3] = 255;
    }
    return rgba;
  }

  return null;
}

/**
 * Extracts tabular structures from a PDF page by grouping text items
 * into rows (Y-axis) and columns (X-axis).
 */
async function extractTablesFromPage(
  page: PdfjsLib.PDFPageProxy,
  pageNum: number,
  pdfName: string
): Promise<Document[]> {
  const textContent = await page.getTextContent();
  const rowsMap = new Map<number, { x: number; text: string }[]>();

  for (const item of textContent.items) {
    if (!("str" in item) || !item.str.trim()) continue;

    const x = Math.round(item.transform[4]);
    const y = Math.round(item.transform[5]);

    const existingY = Array.from(rowsMap.keys()).find(
      (key) => Math.abs(key - y) <= 5
    );
    const rowKey = existingY ?? y;

    if (!rowsMap.has(rowKey)) {
      rowsMap.set(rowKey, []);
    }
    rowsMap.get(rowKey)!.push({ x, text: item.str.trim() });
  }

  const sortedRows = Array.from(rowsMap.entries())
    .sort((a, b) => b[0] - a[0])
    .map(([, cells]) => cells.sort((a, b) => a.x - b.x));

  const tableLines = sortedRows
    .filter((row) => row.length >= 2)
    .map((row) => `| ${row.map((cell) => cell.text).join(" | ")} |`);

  if (tableLines.length < 2) {
    return [];
  }

  return [
    new Document({
      pageContent: tableLines.join("\n"),
      metadata: {
        pdfName,
        page: pageNum,
        docType: "pdf_table",
      },
    }),
  ];
}

/**
 * Extracts embedded images from a PDF page and encodes them as PNG files
 * inside public/extracted_pdf_assets (no native canvas dependency required).
 */
async function extractImagesFromPage(
  page: PdfjsLib.PDFPageProxy,
  pageNum: number,
  pdfName: string,
  outputDir: string,
  paintImageXObjectOp: number
): Promise<ExtractedImage[]> {
  const operatorList = await page.getOperatorList();
  const extracted: ExtractedImage[] = [];
  let imageIndex = 0;

  for (let i = 0; i < operatorList.fnArray.length; i++) {
    const fn = operatorList.fnArray[i];
    if (fn !== paintImageXObjectOp) continue;

    const imageName = operatorList.argsArray[i][0] as string;

    try {
      const imgObj = await new Promise<{
        width?: number;
        height?: number;
        data?: Uint8Array | Uint8ClampedArray;
      }>((resolve, reject) => {
        page.objs.get(imageName, (obj: unknown) => {
          if (obj && typeof obj === "object") {
            resolve(
              obj as {
                width?: number;
                height?: number;
                data?: Uint8Array | Uint8ClampedArray;
              }
            );
          } else {
            reject(new Error(`Unable to resolve image object: ${imageName}`));
          }
        });
      });

      if (!imgObj.width || !imgObj.height || !imgObj.data) {
        continue;
      }

      const rgba = toRgbaBuffer(imgObj.width, imgObj.height, imgObj.data);
      if (!rgba) continue;

      const pngBuffer = encodeRgbaToPng(imgObj.width, imgObj.height, rgba);

      imageIndex++;
      const sanitizedPdfName = pdfName.replace(/[^a-zA-Z0-9_-]/g, "_");
      const fileName = `${sanitizedPdfName}_page_${pageNum}_img_${imageIndex}.png`;
      const imagePath = path.join(outputDir, fileName);

      await fs.promises.writeFile(imagePath, pngBuffer);
      extracted.push({ pageNum, imagePath });
    } catch (error) {
      console.error(
        `Error extracting image on page ${pageNum} of ${pdfName}:`,
        error
      );
    }
  }

  return extracted;
}

/**
 * Loads a PDF, extracts tables and embedded images, summarizes images via
 * readImageTool, and returns LangChain Documents for pgvector storage.
 */
export async function loadPdfDocsWithImagesAndTables(props: {
  filePath: string;
  userId: string;
}): Promise<{
  imageSummaries: Document[];
  documentTables: Document[];
}> {
  const { filePath, userId } = props;
  const pdfName = path.basename(filePath);

  const outputDir = path.join(process.cwd(), "public", "extracted_pdf_assets");
  await fs.promises.mkdir(outputDir, { recursive: true });

  const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const dataBuffer = new Uint8Array(await fs.promises.readFile(filePath));
  const loadingTask = pdfjsLib.getDocument({
    data: dataBuffer,
    useWorkerFetch: false,
    isEvalSupported: false,
    verbosity: 0,
  });
  const pdfDoc = await loadingTask.promise;

  const tableDocuments: Document[] = [];
  const allExtractedImages: ExtractedImage[] = [];

  try {
    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);

      const pageTables = await extractTablesFromPage(page, pageNum, pdfName);
      tableDocuments.push(...pageTables);

      const pageImages = await extractImagesFromPage(
        page,
        pageNum,
        pdfName,
        outputDir,
        pdfjsLib.OPS.paintImageXObject
      );
      allExtractedImages.push(...pageImages);
    }
  } finally {
    await pdfDoc.destroy().catch(() => undefined);
  }

  const imageSummaries: Document[] = [];

  for (const img of allExtractedImages) {
    try {
      const { success, summary } = await readImageTool.invoke(
        { imageUrl: img.imagePath },
        { configurable: { userId } }
      );

      if (success && summary) {
        imageSummaries.push(
          new Document({
            pageContent: summary,
            metadata: {
              pdfName,
              page: img.pageNum,
              imagePath: img.imagePath,
              docType: "image_summary",
            },
          })
        );
      }
    } catch (error) {
      console.error(
        `Error summarizing image on page ${img.pageNum}:`,
        error
      );
    }
  }

  return {
    imageSummaries,
    documentTables: tableDocuments,
  };
}

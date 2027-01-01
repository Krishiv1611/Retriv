import type { NextFunction, Request, Response } from "express";
import { isValidObjectId } from "mongoose";
import ParentChunk from "@/models/parentChunkSchema";
import { getDocById, updateDoc } from "@/modules/controllers/doc.controller";
import { getLlmErrorMessage, LlmUserError } from "@/modules/llm/llmError";
import { mindMapPipeline } from "@/modules/rag-engine/reports/mind-map-pipeline";
import type { ReportKind } from "@/modules/rag-engine/reports/prompts";
import { reportPipeline } from "@/modules/rag-engine/reports/report-pipeline";

// Uploaded files are deleted after processing, so the text comes from the saved chunks.
export async function getDocText(docId: string, userId: string) {
  const chunks = await ParentChunk.find({ docId, userId })
    .sort({ _id: 1 })
    .select("content")
    .lean<Array<{ content: string }>>();

  return chunks.map((chunk) => chunk.content).join("\n\n");
}

async function createReport(kind: ReportKind, docId: string, userId: string) {
  const text = await getDocText(docId, userId);
  if (!text.trim()) {
    throw new LlmUserError(
      "This document is still being processed. Try again in a minute."
    );
  }

  const report = await reportPipeline({ text, kind, userId });
  await updateDoc(docId, { [kind]: report }, userId);
  return report;
}

async function handleReport(
  req: Request<{ docId: string }>,
  res: Response,
  next: NextFunction,
  generate: (
    docId: string,
    userId: string,
    savedSummary: string
  ) => Promise<unknown>
) {
  try {
    const userId = req.user?._id?.toString();
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    const { docId } = req.params;
    if (!isValidObjectId(docId)) {
      return res.status(400).json({ message: "Invalid docId" });
    }

    const doc = await getDocById(docId, userId);
    if (!doc) {
      return res.status(404).json({ message: "Document not found" });
    }

    try {
      await generate(docId, userId, doc.summary);
    } catch (error) {
      console.error("Report generation failed:", error);
      const status = error instanceof LlmUserError ? error.status : 502;
      return res.status(status).json({ message: getLlmErrorMessage(error) });
    }

    return res.status(200).json(await getDocById(docId, userId));
  } catch (error) {
    next(error);
  }
}

export async function createSummaryHandler(
  req: Request<{ docId: string }>,
  res: Response,
  next: NextFunction
) {
  return handleReport(req, res, next, (docId, userId) =>
    createReport("summary", docId, userId)
  );
}

export async function createStudyGuideHandler(
  req: Request<{ docId: string }>,
  res: Response,
  next: NextFunction
) {
  return handleReport(req, res, next, (docId, userId) =>
    createReport("studyGuide", docId, userId)
  );
}

// The mind map is made from the summary, so it needs only one more call.
export async function createVisualGraphHandler(
  req: Request<{ docId: string }>,
  res: Response,
  next: NextFunction
) {
  return handleReport(req, res, next, async (docId, userId, savedSummary) => {
    const summary =
      savedSummary || (await createReport("summary", docId, userId));
    const visualGraph = await mindMapPipeline({ summary, userId });
    await updateDoc(docId, { visualGraph }, userId);
  });
}

import type { NextFunction, Request, Response } from "express";
import fs from "node:fs/promises";
import path from "node:path";
import { isValidObjectId, type Types } from "mongoose";
import Doc from "@/models/docSchema";
import { getProjectById } from "@/modules/controllers/project.controller";
import { getAgenda } from "@/modules/background-jobs";
import {
  DOC_EMBEDDING_JOB,
  DOC_WEB_EMBEDDING_JOB,
  type DocEmbeddingJobData,
  type DocWebEmbeddingJobData,
} from "@/modules/background-jobs/runJobs";
import { loadweb } from "@/modules/document-loaders/document-loader";
import { getUserLLM } from "@/modules/llm";
import { LlmUserError } from "@/modules/llm/llmError";
import { deleteDocumentChunks } from "@/modules/embeddings/multi-model-embedding";

export interface CreateDocInput {
  fileName: string;
  userId: string | Types.ObjectId;
  projectId: string | Types.ObjectId;
  summary?: string;
  studyGuide?: string;
  visualGraph?: string;
}

export interface UpdateDocInput {
  fileName?: string;
  summary?: string;
  studyGuide?: string;
  visualGraph?: string;
}

export async function createDoc({
  fileName,
  userId,
  projectId,
  summary,
  studyGuide,
  visualGraph,
}: CreateDocInput) {
  return Doc.create({
    fileName,
    userId,
    projectId,
    summary,
    studyGuide,
    visualGraph,
  });
}

export async function getDocById(
  docId: string | Types.ObjectId,
  userId?: string | Types.ObjectId
) {
  const filter = userId ? { _id: docId, userId } : { _id: docId };
  return Doc.findOne(filter);
}

export async function getDocsByProject(
  projectId: string | Types.ObjectId,
  userId?: string | Types.ObjectId
) {
  const filter = userId ? { projectId, userId } : { projectId };
  return Doc.find(filter).sort({ createdAt: -1 });
}

export async function updateDoc(
  docId: string | Types.ObjectId,
  data: UpdateDocInput,
  userId?: string | Types.ObjectId
) {
  const updates: UpdateDocInput = {};
  if (data.fileName !== undefined) updates.fileName = data.fileName;
  if (data.summary !== undefined) updates.summary = data.summary;
  if (data.studyGuide !== undefined) updates.studyGuide = data.studyGuide;
  if (data.visualGraph !== undefined) updates.visualGraph = data.visualGraph;

  const filter = userId ? { _id: docId, userId } : { _id: docId };
  return Doc.findOneAndUpdate(filter, updates, {
    new: true,
    runValidators: true,
  });
}

export async function deleteDoc(
  docId: string | Types.ObjectId,
  userId?: string | Types.ObjectId
) {
  const filter = userId ? { _id: docId, userId } : { _id: docId };
  return Doc.findOneAndDelete(filter);
}

// Without a usable key the background job would fail later without telling the user.
async function getKeyProblem(userId: string): Promise<string | null> {
  try {
    await getUserLLM(userId);
    return null;
  } catch (error) {
    if (error instanceof LlmUserError) return error.message;
    throw error;
  }
}

async function removeTempFile(filePath?: string) {
  if (!filePath) return;
  await fs.unlink(filePath).catch(() => undefined);
}

async function handleDocumentUpload(
  req: Request,
  res: Response,
  next: NextFunction,
  expectedExtensions: Set<string>
) {
  let queuedForBackground = false;

  try {
    const userId = req.user?._id;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    if (!req.file) {
      return res.status(400).json({ message: "File is required" });
    }

    const ext = path.extname(req.file.originalname).toLowerCase();
    if (!expectedExtensions.has(ext)) {
      return res.status(400).json({
        message: `Invalid file extension for this endpoint. Expected: ${Array.from(expectedExtensions).join(", ")}`,
      });
    }

    const { projectId } = req.body ?? {};
    if (typeof projectId !== "string" || !isValidObjectId(projectId)) {
      return res.status(400).json({ message: "Invalid projectId" });
    }

    const project = await getProjectById(projectId, userId);
    if (!project) {
      return res.status(404).json({ message: "Project not found" });
    }

    const keyProblem = await getKeyProblem(userId.toString());
    if (keyProblem) {
      return res.status(400).json({ message: keyProblem });
    }

    const doc = await createDoc({
      fileName: req.file.originalname,
      userId,
      projectId,
    });

    try {
      const agenda = getAgenda();
      const job = await agenda.now<DocEmbeddingJobData>(DOC_EMBEDDING_JOB, {
        filePath: req.file.path,
        userId: userId.toString(),
        projectId,
        docId: doc._id.toString(),
      });
      queuedForBackground = true;

      return res.status(202).json({
        doc,
        jobId: job.attrs._id?.toString(),
        status: "queued",
      });
    } catch (queueError) {
      await deleteDoc(doc._id, userId).catch(() => undefined);
      throw queueError;
    }
  } catch (error) {
    next(error);
  } finally {
    if (!queuedForBackground) {
      await removeTempFile(req.file?.path);
    }
  }
}

export async function createDocumentPdf(
  req: Request,
  res: Response,
  next: NextFunction
) {
  return handleDocumentUpload(req, res, next, new Set([".pdf"]));
}

export async function createDocumentTxtOrMarkdown(
  req: Request,
  res: Response,
  next: NextFunction
) {
  return handleDocumentUpload(req, res, next, new Set([".txt", ".md"]));
}

export async function createDocumentWebLink(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const userId = req.user?._id;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    const { url, projectId } = req.body ?? {};
    if (typeof url !== "string" || !url.trim()) {
      return res.status(400).json({ message: "url must be a non-empty string" });
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(url.trim());
    } catch {
      return res.status(400).json({ message: "Invalid url" });
    }
    if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
      return res
        .status(400)
        .json({ message: "url must use http or https protocol" });
    }

    if (typeof projectId !== "string" || !isValidObjectId(projectId)) {
      return res.status(400).json({ message: "Invalid projectId" });
    }

    const project = await getProjectById(projectId, userId);
    if (!project) {
      return res.status(404).json({ message: "Project not found" });
    }

    const keyProblem = await getKeyProblem(userId.toString());
    if (keyProblem) {
      return res.status(400).json({ message: keyProblem });
    }

    const rawDocs = await loadweb(parsedUrl.toString());
    const doc = await createDoc({
      fileName: parsedUrl.toString(),
      userId,
      projectId,
    });

    try {
      const agenda = getAgenda();
      const job = await agenda.now<DocWebEmbeddingJobData>(
        DOC_WEB_EMBEDDING_JOB,
        {
          url: parsedUrl.toString(),
          userId: userId.toString(),
          projectId,
          docId: doc._id.toString(),
          docArray: rawDocs.map((d) => ({
            pageContent: d.pageContent,
            metadata: d.metadata,
          })),
        }
      );

      return res.status(202).json({
        doc,
        jobId: job.attrs._id?.toString(),
        status: "queued",
      });
    } catch (queueError) {
      await deleteDoc(doc._id, userId).catch(() => undefined);
      throw queueError;
    }
  } catch (error) {
    next(error);
  }
}

export async function createDocHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const userId = req.user?._id;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    const { fileName, projectId, summary, studyGuide, visualGraph } =
      req.body ?? {};

    if (typeof fileName !== "string" || !fileName.trim()) {
      return res
        .status(400)
        .json({ message: "fileName must be a non-empty string" });
    }
    if (typeof projectId !== "string" || !isValidObjectId(projectId)) {
      return res.status(400).json({ message: "Invalid projectId" });
    }

    const project = await getProjectById(projectId, userId);
    if (!project) {
      return res.status(404).json({ message: "Project not found" });
    }

    const doc = await createDoc({
      fileName: fileName.trim(),
      userId,
      projectId,
      summary: typeof summary === "string" ? summary : undefined,
      studyGuide: typeof studyGuide === "string" ? studyGuide : undefined,
      visualGraph: typeof visualGraph === "string" ? visualGraph : undefined,
    });

    return res.status(201).json(doc);
  } catch (error) {
    next(error);
  }
}

export async function getDocsByProjectHandler(
  req: Request<{ projectId: string }>,
  res: Response,
  next: NextFunction
) {
  try {
    const userId = req.user?._id;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    const { projectId } = req.params;
    if (!isValidObjectId(projectId)) {
      return res.status(400).json({ message: "Invalid projectId" });
    }

    const docs = await getDocsByProject(projectId, userId);
    return res.status(200).json(docs);
  } catch (error) {
    next(error);
  }
}

export async function getDocByIdHandler(
  req: Request<{ docId: string }>,
  res: Response,
  next: NextFunction
) {
  try {
    const userId = req.user?._id;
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

    return res.status(200).json(doc);
  } catch (error) {
    next(error);
  }
}

export async function updateDocHandler(
  req: Request<{ docId: string }>,
  res: Response,
  next: NextFunction
) {
  try {
    const userId = req.user?._id;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    const { docId } = req.params;
    if (!isValidObjectId(docId)) {
      return res.status(400).json({ message: "Invalid docId" });
    }

    const { fileName, summary, studyGuide, visualGraph } = req.body ?? {};
    if (
      fileName === undefined &&
      summary === undefined &&
      studyGuide === undefined &&
      visualGraph === undefined
    ) {
      return res
        .status(400)
        .json({ message: "Provide at least one field to update" });
    }
    if (
      fileName !== undefined &&
      (typeof fileName !== "string" || !fileName.trim())
    ) {
      return res
        .status(400)
        .json({ message: "fileName must be a non-empty string" });
    }
    if (
      (summary !== undefined && typeof summary !== "string") ||
      (studyGuide !== undefined && typeof studyGuide !== "string") ||
      (visualGraph !== undefined && typeof visualGraph !== "string")
    ) {
      return res
        .status(400)
        .json({ message: "summary, studyGuide, and visualGraph must be strings" });
    }

    const updatedDoc = await updateDoc(
      docId,
      {
        fileName: fileName?.trim(),
        summary,
        studyGuide,
        visualGraph,
      },
      userId
    );
    if (!updatedDoc) {
      return res.status(404).json({ message: "Document not found" });
    }

    return res.status(200).json(updatedDoc);
  } catch (error) {
    next(error);
  }
}

export async function deleteDocHandler(
  req: Request<{ docId: string }>,
  res: Response,
  next: NextFunction
) {
  try {
    const userId = req.user?._id;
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

    await deleteDocumentChunks(docId, userId.toString());
    await deleteDoc(docId, userId);

    return res.status(200).json({ message: "Document deleted" });
  } catch (error) {
    next(error);
  }
}

import fs from "node:fs/promises";
import { Document } from "@langchain/core/documents";
import type { Agenda, Job } from "agenda" with { "resolution-mode": "import" };
import Doc from "@/models/docSchema";
import {
  loadRawDocument,
  loadweb,
} from "@/modules/document-loaders/document-loader";
import {
  deleteDocumentChunks,
  multimodalEmbeddingPipeline,
} from "@/modules/embeddings/multi-model-embedding";
import { generateKnowledgeGraph } from "@/modules/ingestion/knowledge-graph/generateKN";

export const DOC_EMBEDDING_JOB = "docEmbeddingJob";
export const DOC_WEB_EMBEDDING_JOB = "docEmbeddingJobForWebPages";

export interface DocEmbeddingJobData {
  filePath: string;
  userId: string;
  projectId: string;
  docId: string;
}

export interface DocWebEmbeddingJobData {
  url: string;
  userId: string;
  projectId: string;
  docId: string;
  docArray?: Array<{
    pageContent: string;
    metadata?: Record<string, unknown>;
  }>;
}

async function runIngestionWithRollback(props: {
  rawDocs: Document[];
  userId: string;
  projectId: string;
  docId: string;
  filePath?: string;
  sourceUrl?: string;
}) {
  const { rawDocs, userId, projectId, docId, filePath, sourceUrl } = props;

  try {
    // Wait for both to finish, so a rollback never runs while one is still saving
    const results = await Promise.allSettled([
      multimodalEmbeddingPipeline({
        allDocs: rawDocs,
        userId,
        projectId,
        docId,
        filePath,
        sourceUrl,
      }),
      generateKnowledgeGraph({
        rawDocs,
        userId,
        projectId,
        docId,
      }),
    ]);

    const failed = results.find((result) => result.status === "rejected");
    if (failed) throw failed.reason;
  } catch (error) {
    await deleteDocumentChunks(docId, userId).catch(() => undefined);
    await Doc.findOneAndDelete({ _id: docId, userId }).catch(() => undefined);
    throw error;
  }
}

export function runJobs(agenda: Agenda): void {
  // Job for uploaded files (PDF, TXT, Markdown)
  agenda.define<DocEmbeddingJobData>(
    DOC_EMBEDDING_JOB,
    async (job: Job<DocEmbeddingJobData>) => {
      const { filePath, userId, projectId, docId } = job.attrs.data;

      try {
        const rawDocs = await loadRawDocument(filePath);
        await runIngestionWithRollback({
          rawDocs,
          userId,
          projectId,
          docId,
          filePath,
        });
      } finally {
        if (filePath) {
          await fs.unlink(filePath).catch(() => undefined);
        }
      }
    }
  );

  // Job for web pages (uses pre-loaded docArray if provided, or scrapes url)
  agenda.define<DocWebEmbeddingJobData>(
    DOC_WEB_EMBEDDING_JOB,
    async (job: Job<DocWebEmbeddingJobData>) => {
      const { docArray, url, userId, projectId, docId } = job.attrs.data;

      const rawDocs = docArray?.length
        ? docArray.map(
            (d) =>
              new Document({
                pageContent: d.pageContent,
                metadata: d.metadata ?? {},
              })
          )
        : await loadweb(url);

      await runIngestionWithRollback({
        rawDocs,
        userId,
        projectId,
        docId,
        sourceUrl: url,
      });
    }
  );
}

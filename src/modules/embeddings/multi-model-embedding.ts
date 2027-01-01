import { randomUUID } from "node:crypto";
import { Document } from "@langchain/core/documents";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import ParentChunk from "@/models/parentChunkSchema";
import { loadPdfDocsWithImagesAndTables } from "@/modules/embeddings/pdf-helper";
import { loadImagesAndTablesFromWebPages } from "@/modules/embeddings/weblink-helper";
import { initPGVector } from "@/modules/ingestion/pgvector";
import { getUserEmbeddings } from "@/modules/llm";

interface ChunkMetadataProps {
  userId: string;
  projectId: string;
  docId: string;
}

async function createParentDocs(
  rawDocs: Document[],
  { userId, projectId, docId }: ChunkMetadataProps
): Promise<Document[]> {
  const textSplitter = new RecursiveCharacterTextSplitter({
    chunkSize: 4000,
    chunkOverlap: 400,
  });

  const parentChunks: Document[] = [];

  for (const doc of rawDocs) {
    const splits = await textSplitter.splitDocuments([doc]);
    for (const split of splits) {
      parentChunks.push(
        new Document({
          pageContent: split.pageContent,
          metadata: {
            ...split.metadata,
            chunkId: randomUUID(),
            userId,
            projectId,
            docId,
            docType: "parent",
          },
        })
      );
    }
  }

  return parentChunks;
}

async function createChildDocs(
  parentDocs: Document[],
  { userId, projectId, docId }: ChunkMetadataProps
): Promise<Document[]> {
  const textSplitter = new RecursiveCharacterTextSplitter({
    chunkSize: 1000,
    chunkOverlap: 400,
  });

  const childChunks: Document[] = [];

  for (const parentDoc of parentDocs) {
    const splits = await textSplitter.splitDocuments([parentDoc]);
    for (const split of splits) {
      childChunks.push(
        new Document({
          pageContent: split.pageContent,
          metadata: {
            ...split.metadata,
            parentChunkId: parentDoc.metadata.chunkId,
            userId,
            projectId,
            docId,
            docType: "child",
          },
        })
      );
    }
  }

  return childChunks;
}

export async function multimodalEmbeddingPipeline(props: {
  allDocs: Document<Record<string, any>>[];
  userId: string;
  projectId: string;
  docId: string;
  filePath?: string;
  sourceUrl?: string;
  extraDocs?: Document<Record<string, any>>[];
}) {
  const {
    allDocs,
    userId,
    projectId,
    docId,
    filePath,
    sourceUrl,
    extraDocs = [],
  } = props;

  const parentDocs = await createParentDocs(allDocs, {
    userId,
    projectId,
    docId,
  });
  const childDocs = await createChildDocs(parentDocs, {
    userId,
    projectId,
    docId,
  });

  if (parentDocs.length > 0) {
    await ParentChunk.insertMany(
      parentDocs.map((doc) => ({
        chunkId: doc.metadata.chunkId as string,
        content: doc.pageContent,
        metadata: doc.metadata,
        userId,
        projectId,
        docId,
      }))
    );
  }

  const extractedDocs: Document<Record<string, any>>[] = [];
  if (filePath && filePath.toLowerCase().endsWith(".pdf")) {
    const { imageSummaries, documentTables } =
      await loadPdfDocsWithImagesAndTables({ filePath, userId });
    extractedDocs.push(...imageSummaries, ...documentTables);
  }
  if (
    sourceUrl &&
    (sourceUrl.startsWith("http://") || sourceUrl.startsWith("https://"))
  ) {
    const { imageSummaries, tables } = await loadImagesAndTablesFromWebPages(
      [sourceUrl],
      userId
    );
    extractedDocs.push(...imageSummaries, ...tables);
  }

  const enrichedExtras = [...extraDocs, ...extractedDocs].map(
    (doc) =>
      new Document({
        pageContent: doc.pageContent,
        metadata: {
          ...doc.metadata,
          userId,
          projectId,
          docId,
        },
      })
  );

  const childVectorsToStore = [...childDocs, ...enrichedExtras];

  try {
    if (childVectorsToStore.length > 0) {
      const embeddings = await getUserEmbeddings(userId);
      const vectors = await embeddings.embedDocuments(
        childVectorsToStore.map((doc) => doc.pageContent)
      );
      const vectorStore = await initPGVector();
      await vectorStore.addVectors(vectors, childVectorsToStore);
    }
  } catch (error) {
    await ParentChunk.deleteMany({ docId }).catch(() => undefined);
    throw error;
  }

  return {
    parentCount: parentDocs.length,
    childCount: childDocs.length,
    extraCount: enrichedExtras.length,
    totalVectorsStored: childVectorsToStore.length,
  };
}

export async function fetchParentChunksByIds(
  parentIds: string[],
  userId: string,
  projectId: string
) {
  if (parentIds.length === 0) return [];

  const uniqueIds = [...new Set(parentIds)];
  const docs = await ParentChunk.find({
    chunkId: { $in: uniqueIds },
    userId,
    projectId,
  }).lean();

  const byId = new Map(docs.map((doc) => [doc.chunkId, doc]));
  return uniqueIds.flatMap((id) => {
    const match = byId.get(id);
    return match ? [match] : [];
  });
}

export async function deleteDocumentChunks(docId: string, userId: string) {
  const vectorStore = await initPGVector();

  await vectorStore.delete({ filter: { docId, userId } });
  await ParentChunk.deleteMany({ docId, userId });
}

import { Document } from "@langchain/core/documents";
import { fetchParentChunksByIds } from "@/modules/embeddings/multi-model-embedding";
import { initPGVector } from "@/modules/ingestion/pgvector";
import { getUserEmbeddings } from "@/modules/llm";
import { rerankDocuments } from "@/modules/rag-engine/reranker/reranker";

export async function semanticSearchPipeline(props: {
  query: string;
  userId: string;
  projectId: string;
}) {
  const { query, userId, projectId } = props;

  const embeddings = await getUserEmbeddings(userId);
  const [vectorStore, queryVector] = await Promise.all([
    initPGVector(),
    embeddings.embedQuery(query),
  ]);

  const TOP_CHILD_DOCS = 30;
  const TOP_IMAGE_SUMMARIES = 3;
  const TOP_PARENT_DOCS = 6;

  // 1 & 2. Retrieve matching child chunks and image summaries in parallel
  const [childResults, imageResults] = await Promise.all([
    vectorStore.similaritySearchVectorWithScore(queryVector, TOP_CHILD_DOCS, {
      userId,
      projectId,
      docType: "child",
    }),
    vectorStore.similaritySearchVectorWithScore(queryVector, TOP_IMAGE_SUMMARIES, {
      userId,
      projectId,
      docType: "image_summary",
    }),
  ]);

  const childDocs = childResults.map(([doc]) => doc);
  const imageSummaries = imageResults.map(([doc]) => doc);

  // 3. Rerank the child chunks so the best matches come first
  const rankedChildDocs = await rerankDocuments(query, childDocs);

  // 4. Collect unique parent chunk IDs in ranked order
  const parentChunkIds = Array.from(
    new Set(
      rankedChildDocs
        .map((doc) => doc.metadata?.parentChunkId)
        .filter((id): id is string => typeof id === "string" && id.length > 0)
    )
  ).slice(0, TOP_PARENT_DOCS);

  // 5. Fetch the full parent chunks from MongoDB ParentChunk store
  const parentRecords = await fetchParentChunksByIds(
    parentChunkIds,
    userId,
    projectId
  );

  const retrievedParentDocs: Document[] = parentRecords.map(
    (record) =>
      new Document({
        pageContent: record.content,
        metadata:
          (record.metadata as Record<string, unknown> | undefined) ?? {},
      })
  );

  return {
    query,
    imageSummaries,
    retrievedParentDocs,
  };
}

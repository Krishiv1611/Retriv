import { Document } from "@langchain/core/documents";
import { createGeminiEmbeddings } from "@/modules/embeddings";
import { fetchParentChunksByIds } from "@/modules/embeddings/multi-model-embedding";
import { initPGVector } from "@/modules/ingestion/pgvector";

export async function semanticSearchPipeline(props: {
  query: string;
  userId: string;
  projectId: string;
}) {
  const { query, userId, projectId } = props;

  const embeddings = createGeminiEmbeddings();
  const vectorStore = await initPGVector(embeddings);

  const TOP_CHILD_DOCS = 10;
  const TOP_IMAGE_SUMMARIES = 3;
  const TOP_PARENT_DOCS = 6;

  // 1 & 2. Retrieve matching child chunks and image summaries in parallel
  const [childDocs, imageSummaries] = await Promise.all([
    vectorStore.similaritySearch(query, TOP_CHILD_DOCS, {
      userId,
      projectId,
      docType: "child",
    }),
    vectorStore.similaritySearch(query, TOP_IMAGE_SUMMARIES, {
      userId,
      projectId,
      docType: "image_summary",
    }),
  ]);

  // 3. Collect unique parent chunk IDs in hit order
  const parentChunkIds = Array.from(
    new Set(
      childDocs
        .map((doc) => doc.metadata?.parentChunkId)
        .filter((id): id is string => typeof id === "string" && id.length > 0)
    )
  ).slice(0, TOP_PARENT_DOCS);

  // 4. Fetch the full parent chunks from MongoDB ParentChunk store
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

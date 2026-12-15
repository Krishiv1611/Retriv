import { PGVectorStore, type PGVectorStoreArgs } from "@langchain/pgvector";
import type { EmbeddingsInterface } from "@langchain/core/embeddings";
import {
  createGeminiEmbeddings,
  GEMINI_EMBEDDING_DIMENSIONS,
} from "@/modules/embeddings";

let initPromise: Promise<PGVectorStore> | null = null;

export function initPGVector(
  embeddings: EmbeddingsInterface = createGeminiEmbeddings(),
  dimensions: number = GEMINI_EMBEDDING_DIMENSIONS
): Promise<PGVectorStore> {
  if (initPromise) {
    return initPromise;
  }

  const connectionString =
    process.env.DATABASE_URL || process.env.NEON_DATABASE_URL;

  if (!connectionString) {
    throw new Error(
      "DATABASE_URL (or NEON_DATABASE_URL) is not defined in environment variables."
    );
  }

  const config: PGVectorStoreArgs & { dimensions?: number } = {
    postgresConnectionOptions: {
      connectionString,
      ssl: { rejectUnauthorized: false },
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    },
    tableName: process.env.PG_VECTOR_TABLE_NAME || "rag_documents",
    columns: {
      idColumnName: "id",
      vectorColumnName: "vector",
      contentColumnName: "content",
      metadataColumnName: "metadata",
    },
    distanceStrategy: "cosine",
    dimensions,
  };

  const promise = PGVectorStore.initialize(embeddings, config).catch(
    (err: unknown) => {
      initPromise = null;
      throw err;
    }
  );

  initPromise = promise;
  return promise;
}

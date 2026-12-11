import { PGVectorStore, type PGVectorStoreArgs } from "@langchain/pgvector";
import type { EmbeddingsInterface } from "@langchain/core/embeddings";

let initPromise: Promise<PGVectorStore> | null = null;

export function initPGVector(
  embeddings: EmbeddingsInterface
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

  const config: PGVectorStoreArgs = {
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

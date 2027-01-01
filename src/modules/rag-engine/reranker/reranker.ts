import { CohereRerank } from "@langchain/cohere";
import type { DocumentInterface } from "@langchain/core/documents";
import type { BaseDocumentCompressor } from "@langchain/core/retrievers/document_compressors";
import { CohereClient } from "cohere-ai";
import { MiniLmReranker } from "@/modules/rag-engine/reranker/miniLmReranker";

const DEFAULT_RERANK_MODEL = "rerank-v5.0-pro";
const RERANK_TIMEOUT_MS = 8000;
const COHERE_PAUSE_MS = 10 * 60 * 1000;

// Set after a limit error, so searches go straight to MiniLM until then
let coherePausedUntil = 0;

async function runReranker(
  reranker: BaseDocumentCompressor,
  query: string,
  documents: DocumentInterface[]
) {
  let timer: NodeJS.Timeout | undefined;

  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`Timed out after ${RERANK_TIMEOUT_MS}ms`)),
      RERANK_TIMEOUT_MS
    );
  });

  try {
    return await Promise.race([
      reranker.compressDocuments(documents, query),
      timeout,
    ]);
  } finally {
    clearTimeout(timer);
  }
}

// Sorts documents by how well they answer the query, best first.
// Tries Cohere, then MiniLM on our own server, then keeps the original order.
export async function rerankDocuments(
  query: string,
  documents: DocumentInterface[]
): Promise<DocumentInterface[]> {
  if (documents.length < 2) return documents;

  const apiKey = process.env.COHERE_API_KEY;

  if (apiKey && Date.now() >= coherePausedUntil) {
    try {
      const cohere = new CohereRerank({
        // No retries, because MiniLM takes over when Cohere fails
        client: new CohereClient({ token: apiKey, maxRetries: 0 }),
        model: process.env.COHERE_RERANK_MODEL || DEFAULT_RERANK_MODEL,
        topN: documents.length,
      });
      const ranked = await runReranker(cohere, query, documents);

      console.log(`[Reranker] Cohere reranked ${ranked.length} chunks.`);
      return ranked;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[Reranker] Cohere failed, trying MiniLM: ${message}`);

      if ((error as { statusCode?: number })?.statusCode === 429) {
        coherePausedUntil = Date.now() + COHERE_PAUSE_MS;
        console.warn("[Reranker] Cohere limit reached, pausing it for 10 minutes.");
      }
    }
  }

  try {
    const ranked = await runReranker(new MiniLmReranker(), query, documents);

    console.log(`[Reranker] MiniLM reranked ${ranked.length} chunks.`);
    return ranked;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[Reranker] MiniLM failed, using original order: ${message}`);
    return documents;
  }
}

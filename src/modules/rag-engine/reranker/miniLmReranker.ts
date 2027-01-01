import type { DocumentInterface } from "@langchain/core/documents";
import { BaseDocumentCompressor } from "@langchain/core/retrievers/document_compressors";

const MINI_LM_MODEL = "Xenova/ms-marco-MiniLM-L-6-v2";
const BATCH_SIZE = 4;

async function loadMiniLm() {
  const { AutoTokenizer, AutoModelForSequenceClassification } = await import(
    "@huggingface/transformers"
  );

  const [tokenizer, model] = await Promise.all([
    AutoTokenizer.from_pretrained(MINI_LM_MODEL),
    AutoModelForSequenceClassification.from_pretrained(MINI_LM_MODEL, {
      dtype: "q8",
      device: "cpu",
    }),
  ]);

  return { tokenizer, model };
}

let miniLm: ReturnType<typeof loadMiniLm> | undefined;

// Loads the model once, on first use. A failed load is tried again next time.
function getMiniLm() {
  if (!miniLm) {
    miniLm = loadMiniLm().catch((error) => {
      miniLm = undefined;
      throw error;
    });
  }

  return miniLm;
}

// LangChain JS has no local reranker, so this adds one that runs on our own server.
export class MiniLmReranker extends BaseDocumentCompressor {
  async compressDocuments(
    documents: DocumentInterface[],
    query: string
  ): Promise<DocumentInterface[]> {
    if (documents.length === 0) return [];

    const { tokenizer, model } = await getMiniLm();

    const scores: number[] = [];

    // The model reads the query and a chunk together and gives the pair one score.
    // Small batches keep memory use low.
    for (let i = 0; i < documents.length; i += BATCH_SIZE) {
      const batch = documents.slice(i, i + BATCH_SIZE);
      const inputs = tokenizer(
        batch.map(() => query),
        {
          text_pair: batch.map((doc) => doc.pageContent),
          padding: true,
          truncation: true,
        }
      );
      const { logits } = await model(inputs);
      scores.push(...(logits.data as Float32Array));
    }

    return documents
      .map((doc, index) => ({ doc, score: scores[index] }))
      .sort((a, b) => b.score - a.score)
      .map(({ doc }) => doc);
  }
}

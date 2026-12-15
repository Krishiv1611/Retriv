import { GoogleGenerativeAIEmbeddings } from "@langchain/google-genai";

export const GEMINI_EMBEDDING_MODEL = "gemini-embedding-001";
export const GEMINI_EMBEDDING_DIMENSIONS = 1536;

export function createGeminiEmbeddings(): GoogleGenerativeAIEmbeddings {
  return new GoogleGenerativeAIEmbeddings({
    apiKey: process.env.GOOGLE_API_KEY,
    model: GEMINI_EMBEDDING_MODEL,
    outputDimensionality: GEMINI_EMBEDDING_DIMENSIONS,
  });
}

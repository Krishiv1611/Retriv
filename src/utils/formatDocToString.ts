import { Document } from "@langchain/core/documents";

export function formatDocumentsAsString(docs: Document[]): string {
  if (!docs || docs.length === 0) {
    return "No relevant documents found.";
  }

  return docs
    .map((doc, index) => {
      const source =
        doc.metadata?.source ??
        doc.metadata?.sourceUrl ??
        doc.metadata?.pdfName ??
        "Unknown source";
      const page = doc.metadata?.page ?? doc.metadata?.loc?.pageNumber;
      const docType = doc.metadata?.docType;
      const parts = [
        `Document ${index + 1}`,
        `Source: ${source}`,
        page !== undefined ? `Page: ${page}` : null,
        docType ? `Type: ${docType}` : null,
      ].filter(Boolean);
      const header = `[${parts.join(" | ")}]`;

      return `${header}\n${doc.pageContent}`;
    })
    .join("\n\n---\n\n");
}
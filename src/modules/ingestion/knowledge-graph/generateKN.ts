import { Document } from "@langchain/core/documents";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { z } from "zod";
import { queryKnowledgeGraph } from "@/modules/ingestion/knowledge-graph";
import { knGraphPrompt } from "@/modules/ingestion/knowledge-graph/prompt";
import { getGeminiLLM } from "@/modules/llm";

export const GraphExtractionSchema = z.object({
  nodes: z
    .array(
      z.object({
        id: z.string().describe("The unique identifier/name of the entity"),
        type: z
          .string()
          .describe(
            "The category/label of the entity (e.g., Object, Location, Person)"
          ),
      })
    )
    .describe("List of extracted entities"),
  relationships: z
    .array(
      z.object({
        source: z.string().describe("The id of the starting node"),
        target: z.string().describe("The id of the destination node"),
        type: z
          .string()
          .describe("The type of relationship (e.g., CONTAINS, RELATES_TO)"),
      })
    )
    .describe("List of directed connections between nodes"),
});

export interface GenerateKnowledgeGraphParams {
  rawDocs: Document[];
  userId: string;
  projectId: string;
  docId?: string;
}

export interface KnowledgeGraphStats {
  chunksProcessed: number;
  nodesMerged: number;
  relationshipsMerged: number;
}

function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function normalizeNodeId(value: string): string {
  return normalizeText(value).toLowerCase();
}

function sanitizeCypherIdentifier(value: string, fallback: string): string {
  const cleaned = value
    .trim()
    .replace(/[^a-zA-Z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (!cleaned) return fallback;
  return /^[0-9]/.test(cleaned) ? `_${cleaned}` : cleaned;
}

export async function generateKnowledgeGraph({
  rawDocs,
  userId,
  projectId,
  docId,
}: GenerateKnowledgeGraphParams): Promise<KnowledgeGraphStats> {
  if (rawDocs.length === 0) {
    return { chunksProcessed: 0, nodesMerged: 0, relationshipsMerged: 0 };
  }

  const safeUserId = sanitizeCypherIdentifier(userId, "user");
  const safeProjectId = sanitizeCypherIdentifier(projectId, "project");
  const tenantLabel = `User_${safeUserId}_Project_${safeProjectId}`;

  const model = getGeminiLLM({ temperature: 0 });
  const structuredModel = model.withStructuredOutput(GraphExtractionSchema);

  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: 1500,
    chunkOverlap: 200,
  });

  const chunks = await splitter.splitDocuments(rawDocs);

  let nodesMerged = 0;
  let relationshipsMerged = 0;

  for (const chunk of chunks) {
    const prompt = knGraphPrompt(chunk.pageContent);
    const result = await structuredModel.invoke(prompt);

    if (!result) {
      continue;
    }

    for (const node of result.nodes ?? []) {
      const displayName = normalizeText(node.id);
      const normalizedId = normalizeNodeId(node.id);
      if (!normalizedId) continue;

      const nodeLabel = sanitizeCypherIdentifier(node.type, "Entity");

      await queryKnowledgeGraph(
        `
        MERGE (n:${tenantLabel} { id: $id })
        ON CREATE SET
          n.name = $name,
          n.type = $type,
          n.userId = $userId,
          n.projectId = $projectId,
          n.docIds = CASE WHEN $docId IS NULL THEN [] ELSE [$docId] END
        ON MATCH SET
          n.type = coalesce(n.type, $type),
          n.docIds = CASE
            WHEN $docId IS NOT NULL AND NOT $docId IN coalesce(n.docIds, [])
            THEN coalesce(n.docIds, []) + $docId
            ELSE coalesce(n.docIds, [])
          END
        SET n:${nodeLabel}
        `,
        {
          id: normalizedId,
          name: displayName,
          type: node.type.trim() || "Entity",
          userId,
          projectId,
          docId: docId ?? null,
        },
        "WRITE"
      );
      nodesMerged++;
    }

    for (const rel of result.relationships ?? []) {
      const sourceName = normalizeText(rel.source);
      const targetName = normalizeText(rel.target);
      const sourceId = normalizeNodeId(rel.source);
      const targetId = normalizeNodeId(rel.target);
      if (!sourceId || !targetId) continue;

      const relType = sanitizeCypherIdentifier(
        rel.type.toUpperCase(),
        "RELATES_TO"
      );

      await queryKnowledgeGraph(
        `
        MERGE (source:${tenantLabel} { id: $sourceId })
        ON CREATE SET
          source.name = $sourceName,
          source.userId = $userId,
          source.projectId = $projectId,
          source.docIds = CASE WHEN $docId IS NULL THEN [] ELSE [$docId] END
        ON MATCH SET
          source.docIds = CASE
            WHEN $docId IS NOT NULL AND NOT $docId IN coalesce(source.docIds, [])
            THEN coalesce(source.docIds, []) + $docId
            ELSE coalesce(source.docIds, [])
          END
        MERGE (target:${tenantLabel} { id: $targetId })
        ON CREATE SET
          target.name = $targetName,
          target.userId = $userId,
          target.projectId = $projectId,
          target.docIds = CASE WHEN $docId IS NULL THEN [] ELSE [$docId] END
        ON MATCH SET
          target.docIds = CASE
            WHEN $docId IS NOT NULL AND NOT $docId IN coalesce(target.docIds, [])
            THEN coalesce(target.docIds, []) + $docId
            ELSE coalesce(target.docIds, [])
          END
        MERGE (source)-[r:${relType}]->(target)
        ON CREATE SET
          r.type = $type,
          r.userId = $userId,
          r.projectId = $projectId,
          r.docId = $docId
        `,
        {
          sourceId,
          sourceName,
          targetId,
          targetName,
          type: rel.type.trim().toUpperCase() || "RELATES_TO",
          userId,
          projectId,
          docId: docId ?? null,
        },
        "WRITE"
      );
      relationshipsMerged++;
    }
  }

  return {
    chunksProcessed: chunks.length,
    nodesMerged,
    relationshipsMerged,
  };
}

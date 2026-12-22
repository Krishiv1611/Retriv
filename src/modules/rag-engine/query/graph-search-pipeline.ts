import {
  buildTenantLabel,
  normalizeNodeId,
  queryKnowledgeGraph,
  sanitizeCypherIdentifier,
} from "@/modules/ingestion/knowledge-graph";

export interface GraphSearchProps {
  searchKeywords: string[];
  userId?: string;
  projectId?: string;
  normalizedIds?: string[];
  tenantLabel?: string;
}

interface GraphRecord extends Record<string, unknown> {
  sourceName?: string | null;
  sourceLabels?: string[] | null;
  relType?: string | null;
  isOutgoing?: boolean | null;
  targetName?: string | null;
  targetLabels?: string[] | null;
}

function formatNode(
  name: string | null | undefined,
  labels: string[] | null | undefined,
  tenantLabel: string
): string {
  const displayName = name ?? "Unknown";
  const nodeTypes = (labels ?? []).filter((label) => label !== tenantLabel);
  return nodeTypes.length > 0
    ? `${displayName} (${nodeTypes.join(", ")})`
    : displayName;
}

export async function graphSearchPipeline(
  props: GraphSearchProps
): Promise<string> {
  const { searchKeywords, userId, projectId } = props;

  const tenantLabel = props.tenantLabel
    ? sanitizeCypherIdentifier(props.tenantLabel, "Entity")
    : userId && projectId
      ? buildTenantLabel(userId, projectId)
      : null;

  if (!tenantLabel) {
    throw new Error(
      "graphSearchPipeline requires either tenantLabel or userId + projectId."
    );
  }

  const targetIds = Array.from(
    new Set(
      (props.normalizedIds ?? searchKeywords)
        .map(normalizeNodeId)
        .filter(Boolean)
    )
  );

  if (targetIds.length === 0) {
    return searchKeywords.length > 0
      ? `No matching graph entities found for: ${searchKeywords.join(", ")}`
      : "No graph context found.";
  }

  const query = `
    MATCH (source:\`${tenantLabel}\`)
    WHERE source.id IN $targetIds
       OR any(kw IN $targetIds WHERE source.id CONTAINS kw)
    OPTIONAL MATCH (source)-[r]-(target:\`${tenantLabel}\`)
    RETURN
      source.name AS sourceName,
      labels(source) AS sourceLabels,
      type(r) AS relType,
      (r IS NOT NULL AND startNode(r) = source) AS isOutgoing,
      target.name AS targetName,
      labels(target) AS targetLabels
    LIMIT 50
  `;

  const records = await queryKnowledgeGraph<GraphRecord>(
    query,
    { targetIds },
    "READ"
  );

  if (records.length === 0) {
    return searchKeywords.length > 0
      ? `No matching graph entities found for: ${searchKeywords.join(", ")}`
      : "No relevant graph relationships found.";
  }

  const lines = records.map((record) => {
    const sourceFormatted = formatNode(
      record.sourceName,
      record.sourceLabels,
      tenantLabel
    );

    if (!record.relType || !record.targetName) {
      return sourceFormatted;
    }

    const targetFormatted = formatNode(
      record.targetName,
      record.targetLabels,
      tenantLabel
    );

    return record.isOutgoing
      ? `${sourceFormatted} - ${record.relType} -> ${targetFormatted}`
      : `${targetFormatted} - ${record.relType} -> ${sourceFormatted}`;
  });

  return [...new Set(lines)].join("\n");
}
